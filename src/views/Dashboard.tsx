import { useRef, useState } from 'react';
import { useMasters, useStore, ViewName } from '../store';
import { ArchiveEntry, Semester, uid } from '../types';
import { defaultTimeConfig, weeklyLessonSlots } from '../lib/template';
import { seedSemester } from '../seed';
import { readWorkbook, rows as wbRows, parseKode, parseJenjang, parseFormasi, parsePengampu, parseScheduler, mergeMasters, ImportReport } from '../lib/excel';
import { parsePaste } from '../lib/pasteparse';
import { reconcileAssignments } from '../lib/curriculum';
import { validate } from '../lib/scheduleChecks';
import { buildStandaloneHtml, downloadText, ensureSnapshot, openBlobHtml, parseBundle, safeFilename, snapshotOf } from '../lib/archive';

export default function Dashboard() {
  const { data, activeSemesterId, setActiveSemester, setView, update, exportJSON, importJSON } = useStore();
  const m = useMasters();
  const [label, setLabel] = useState('');
  const [useTemplate, setUseTemplate] = useState(false);
  const [paste, setPaste] = useState('');
  const [report, setReport] = useState<ImportReport | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const jsonRef = useRef<HTMLInputElement>(null);
  const bundleRef = useRef<HTMLInputElement>(null);
  if (!data) return null;

  const addSemester = (base?: Semester) => {
    const active = data.semesters.find(s => s.id === activeSemesterId);
    const s: Semester = base
      ? { ...structuredClone(base), id: uid(), label: label || `${base.label} (salinan)`, archives: [], snapshot: undefined }
      : {
          ...seedSemester(), id: uid(), label: label || 'Semester baru', schedule: [],
          // inherit the active semester's time structure unless "template default" is checked
          time: !useTemplate && active ? structuredClone(active.time) : defaultTimeConfig(),
        };
    update(d => { d.semesters.push(s); });
    setActiveSemester(s.id);
    setLabel('');
  };

  const removeSemester = (s: Semester) => {
    const n = s.archives?.length ?? 0;
    if (n && !confirm(`"${s.label}" punya ${n} arsip. Hapus semester beserta seluruh arsipnya?`)) return;
    update(d => { d.semesters = d.semesters.filter(x => x.id !== s.id); });
    if (s.id === activeSemesterId)
      setActiveSemester(data.semesters.find(x => x.id !== s.id)?.id ?? null);
  };

  const archiveHtml = (a: ArchiveEntry) => buildStandaloneHtml(a.label, a.docs.map(d => d.html));

  const importBundle = async (f: File) => {
    const r = parseBundle(await f.text());
    if ('error' in r) { alert(r.error); return; }
    const s = { ...r.semester, id: uid(), archives: [] };
    update(d => { d.semesters.push(s); });
    setActiveSemester(s.id);
  };

  const importExcel = async (files: FileList) => {
    const rep: ImportReport = {
      teachers: { added: [], matched: [] }, subjects: { added: [], matched: [] },
      curriculumCells: 0, assignments: 0, scheduleCells: 0, dropped: [],
    };
    for (const file of Array.from(files)) {
      const wb = await readWorkbook(file);
      const names = wb.SheetNames;
      update(d => {
        // masters from Kode (either workbook)
        const kodeSheet = names.find(n => /^kode$/i.test(n));
        if (kodeSheet) {
          const merged = mergeMasters(d.subjects, d.teachers, parseKode(wbRows(wb, kodeSheet)), rep);
          d.subjects = merged.subjects; d.teachers = merged.teachers;
        }
        const sem = d.semesters.find(s => s.id === activeSemesterId)!;
        const jenjang = names.find(n => /jenjang/i.test(n));
        if (jenjang)
          sem.curriculum = { ...sem.curriculum, ...parseJenjang(wbRows(wb, jenjang), d.subjects, d.rombels, rep) };
        const formasi = names.find(n => /^formasi/i.test(n));
        if (formasi) {
          const asg = parseFormasi(wbRows(wb, formasi), d.subjects, d.teachers, d.rombels);
          mergeAssignments(sem, asg); rep.assignments += asg.length;
        }
        const pengampu = names.find(n => /^pengampu$/i.test(n));
        if (pengampu) {
          const asg = parsePengampu(wbRows(wb, pengampu), d.subjects, d.teachers, d.rombels, sem.curriculum, rep);
          mergeAssignments(sem, asg); rep.assignments += asg.length;
        }
        const sched = names.find(n => /^scheduler$/i.test(n));
        if (sched) {
          const cells = parseScheduler(wbRows(wb, sched), d.subjects, d.teachers, d.rombels, sem.time, rep);
          sem.schedule = cells; rep.scheduleCells += cells.length;
        }
        reconcileAssignments(sem, sem.snapshot?.subjects ?? d.subjects);
      });
    }
    setReport(rep);
  };

  const applyPaste = (kind: 'jenjang' | 'formasi') => {
    const m = parsePaste(paste);
    if (!m.length) return;
    const rep: ImportReport = {
      teachers: { added: [], matched: [] }, subjects: { added: [], matched: [] },
      curriculumCells: 0, assignments: 0, scheduleCells: 0, dropped: [],
    };
    update(d => {
      const sem = d.semesters.find(s => s.id === activeSemesterId)!;
      if (kind === 'jenjang')
        sem.curriculum = { ...sem.curriculum, ...parseJenjang(m, d.subjects, d.rombels, rep) };
      else {
        const asg = parseFormasi(m, d.subjects, d.teachers, d.rombels);
        mergeAssignments(sem, asg); rep.assignments = asg.length;
      }
      reconcileAssignments(sem, sem.snapshot?.subjects ?? d.subjects);
    });
    setReport(rep);
  };

  const exportFile = () => {
    const blob = new Blob([exportJSON()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'ks-scheduler-backup.json';
    a.click();
  };

  const active = data.semesters.find(s => s.id === activeSemesterId);
  const archives = active?.archives ?? [];

  return (
    <>
      <h2>Semester</h2>
      <div className="card">
        <table className="grid">
          <thead><tr><th>Semester</th><th>Master</th><th className="num">Assignment</th><th className="num">Sel terjadwal</th><th className="num">Arsip</th><th></th></tr></thead>
          <tbody>
            {data.semesters.map(s => (
              <tr key={s.id}>
                <td>{s.id === activeSemesterId ? <b>{s.label} (aktif)</b> : s.label}</td>
                <td>{s.snapshot ? <span className="tag">beku</span> : <span className="mut">hidup</span>}</td>
                <td className="num">{s.assignments.length}</td>
                <td className="num">{s.schedule.length}</td>
                <td className="num">{s.archives?.length ?? 0}</td>
                <td className="num">
                  <button className="sm" onClick={() => setActiveSemester(s.id)}>Aktifkan</button>{' '}
                  <button className="sm" onClick={() => addSemester(s)}>Duplikat</button>{' '}
                  <button className="sm danger" onClick={() => removeSemester(s)}>Hapus</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="row" style={{ marginTop: 10 }}>
          <input placeholder="Label semester baru" value={label} onChange={e => setLabel(e.target.value)} />
          <button className="primary" onClick={() => addSemester()}>+ Semester baru</button>
          <label className="mut" style={{ fontSize: 12 }}>
            <input type="checkbox" checked={useTemplate} onChange={e => setUseTemplate(e.target.checked)} /> Mulai dari template default
          </label>
        </div>
        <p className="mut" style={{ fontSize: 12 }}>
          Semester baru mengikuti struktur jam semester aktif (lihat Pengaturan), kecuali template default dicentang.
        </p>
      </div>

      {active && m && (
        <div className="card">
          <h3>Kesiapan — {active.label}</h3>
          <table className="grid" style={{ maxWidth: 760 }}>
            <tbody>
              {checklist(active, m).map((c, i) => (
                <tr key={i}>
                  <td style={{ width: 26 }}>{c.ok ? '✓' : '⚠'}</td>
                  <td>{c.label}{c.detail && <> — <span className="mut">{c.detail}</span></>}</td>
                  <td className="num"><button className="sm" onClick={() => setView(c.view)}>Buka →</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {active && (
        <div className="card">
          <h3>Arsip Semester — {active.label}</h3>
          <div className="row">
            {active.snapshot ? (
              <>
                <span className="tag">Master beku sejak {new Date(active.snapshot.takenAt).toLocaleString('id-ID')}</span>
                <button className="sm" onClick={() => {
                  if (confirm('Perbarui master beku dengan data master terkini? Dokumen arsip lama tidak berubah.'))
                    update(d => { const s = d.semesters.find(x => x.id === active.id); if (s) s.snapshot = snapshotOf(d); });
                }}>Perbarui beku</button>
                <button className="sm" onClick={() => {
                  if (confirm('Cairkan master? Semester ini kembali mengikuti data master hidup.'))
                    update(d => { const s = d.semesters.find(x => x.id === active.id); if (s) s.snapshot = undefined; });
                }}>Cairkan</button>
              </>
            ) : (
              <>
                <span className="mut">Master masih hidup — mengikuti data master global.</span>
                <button className="sm" onClick={() =>
                  update(d => { const s = d.semesters.find(x => x.id === active.id); if (s) ensureSnapshot(s, d); })
                }>Bekukan data master</button>
              </>
            )}
          </div>
          {archives.length === 0 ? (
            <p className="mut">Belum ada arsip. Gunakan tombol 📦 Arsipkan di halaman Struktur / Cetak Jadwal.</p>
          ) : (
            <table className="grid" style={{ marginTop: 8 }}>
              <thead><tr><th>Arsip</th><th>Waktu</th><th className="num">Dok</th><th>Catatan</th><th></th></tr></thead>
              <tbody>
                {archives.map(a => (
                  <tr key={a.id}>
                    <td>{a.label}</td>
                    <td className="mut">{new Date(a.createdAt).toLocaleString('id-ID')}</td>
                    <td className="num">{a.docs.length}</td>
                    <td>
                      <input style={{ width: '100%' }} placeholder="catatan…" value={a.note ?? ''}
                        onChange={e => update(d => {
                          const x = d.semesters.find(s => s.id === active.id)?.archives?.find(y => y.id === a.id);
                          if (x) x.note = e.target.value;
                        })} />
                    </td>
                    <td className="num" style={{ whiteSpace: 'nowrap' }}>
                      <button className="sm" onClick={() => openBlobHtml(archiveHtml(a))}>Lihat</button>{' '}
                      <button className="sm" onClick={() => downloadText(`${safeFilename(a.label)}.html`, archiveHtml(a), 'text/html')}>Unduh .html</button>{' '}
                      <button className="sm" onClick={() => downloadText(`${safeFilename(a.label)}.json`, a.state, 'application/json')}>Unduh .json</button>{' '}
                      <button className="sm danger" onClick={() => {
                        if (confirm('Hapus arsip ini?'))
                          update(d => {
                            const s = d.semesters.find(x => x.id === active.id);
                            if (s) s.archives = (s.archives ?? []).filter(y => y.id !== a.id);
                          });
                      }}>Hapus</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="row" style={{ marginTop: 8 }}>
            <button className="sm" onClick={() => bundleRef.current?.click()}>⬆ Impor arsip (.json)</button>
            <input ref={bundleRef} type="file" accept=".json" hidden
              onChange={async e => {
                const f = e.target.files?.[0];
                if (f) await importBundle(f);
                e.target.value = '';
              }} />
            <span className="mut">Impor berkas .json arsip → semester beku baru.</span>
          </div>
        </div>
      )}

      <div className="card">
        <h3>Impor dari Excel</h3>
        <p className="mut">
          Baca <code>Struktur Kurikulum …xlsx</code> (sheets Kode, Struktur Jenjang, Formasi) dan/atau{' '}
          <code>Jadwal …xlsb</code> (Kode, Pengampu, Scheduler) ke semester aktif.
        </p>
        <input ref={fileRef} type="file" accept=".xlsx,.xlsb" multiple onChange={e => e.target.files && importExcel(e.target.files)} />
        <details style={{ marginTop: 8 }}>
          <summary className="mut">Atau tempel blok tabel dari Excel (TSV)</summary>
          <textarea rows={5} style={{ width: '100%', fontFamily: 'monospace', fontSize: 11 }}
            placeholder="Salin sel di Excel lalu tempel di sini (header baris pertama: label kelas)"
            value={paste} onChange={e => setPaste(e.target.value)} />
          <div className="row">
            <button className="sm" onClick={() => applyPaste('jenjang')}>Terapkan sbg Struktur Jenjang</button>
            <button className="sm" onClick={() => applyPaste('formasi')}>Terapkan sbg Formasi</button>
          </div>
        </details>
        {report && (
          <div className="issues" style={{ marginTop: 8 }}>
            <div>Guru: +{report.teachers.added.length} baru · Mapel: +{report.subjects.added.length} baru · Sel kurikulum: {report.curriculumCells} · Assignment: {report.assignments} · Sel jadwal: {report.scheduleCells}</div>
            {report.dropped.length > 0 && (
              <details><summary className="warn">{report.dropped.length} baris dilewati</summary>
                <ul>{report.dropped.map((d, i) => <li key={i} className="warn">{d}</li>)}</ul>
              </details>
            )}
          </div>
        )}
      </div>

      <div className="card">
        <h3>Backup / Restore</h3>
        <div className="row">
          <button onClick={exportFile}>⬇ Export JSON</button>
          <button onClick={() => jsonRef.current?.click()}>⬆ Import JSON</button>
          <input ref={jsonRef} type="file" accept=".json" hidden
            onChange={async e => {
              const f = e.target.files?.[0];
              if (f) { const err = importJSON(await f.text()); if (err) alert(err); }
            }} />
        </div>
      </div>
    </>
  );
}

type Masters = NonNullable<ReturnType<typeof useMasters>>;

/** Ordered setup checklist for the active semester — pure derived state. */
function checklist(sem: Semester, m: Masters): { ok: boolean; label: string; detail?: string; view: ViewName }[] {
  const hasCurr = Object.values(sem.curriculum).some(row => Object.values(row).some(v => v > 0));
  const unstaffed = m.subjects.filter(s => s.category !== 'extra')
    .reduce((n, s) => n + m.rombels.filter(r =>
      (sem.curriculum[s.id]?.[r.id] ?? 0) > 0 &&
      !sem.assignments.some(a => a.subjectId === s.id && a.rombelId === r.id)).length, 0);
  const quota = sem.assignments.reduce((n, a) => n + a.jp, 0);
  const issues = validate(sem, m.subjects, m.teachers, m.rombels);
  const errs = issues.filter(i => i.level === 'error').length;
  const nArch = sem.archives?.length ?? 0;
  return [
    { ok: true, label: 'Struktur jam & branding', detail: `${weeklyLessonSlots(sem.time)} slot pelajaran/minggu`, view: 'settings' },
    { ok: true, label: 'Data master', detail: `${m.subjects.length} mapel · ${m.teachers.filter(t => t.active).length} guru aktif · ${m.rombels.length} rombel`, view: 'master' },
    { ok: hasCurr, label: 'Kurikulum terisi', detail: hasCurr ? undefined : 'belum ada JP — isi Struktur atau impor Excel', view: 'struktur' },
    { ok: hasCurr && unstaffed === 0, label: 'Pengampu lengkap', detail: !hasCurr ? 'menunggu kurikulum' : unstaffed ? `${unstaffed} mapel belum ada guru` : undefined, view: 'pengampu' },
    { ok: quota > 0 && sem.schedule.length >= quota, label: 'Jadwal terisi', detail: `${sem.schedule.length}/${quota} sel`, view: 'scheduler' },
    { ok: errs === 0, label: 'Validasi', detail: issues.length ? `${errs} error · ${issues.length - errs} warn` : undefined, view: 'scheduler' },
    { ok: nArch > 0, label: 'Arsip approval', detail: nArch ? `${nArch} arsip` : 'belum ada — 📦 Arsipkan di Struktur/Cetak', view: 'print' },
  ];
}

function mergeAssignments(sem: Semester, incoming: Semester['assignments']) {
  const key = (a: Semester['assignments'][0]) => `${a.subjectId}|${a.rombelId}`;
  const existing = new Map(sem.assignments.map(a => [key(a), a]));
  for (const a of incoming) {
    const k = key(a);
    if (existing.has(k)) { const e = existing.get(k)!; e.teacherId = a.teacherId; e.jp = a.jp; e.pinnedSlots = a.pinnedSlots ?? e.pinnedSlots; }
    else sem.assignments.push(a);
  }
}
