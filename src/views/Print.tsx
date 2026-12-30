import { Fragment, useMemo, useRef, useState } from 'react';
import { useMasters, useSemester, useStore } from '../store';
import { ArchivedDoc, Day, DAYS, Rombel, ScheduleCell, Semester, Teacher, uid } from '../types';
import { materializeWeek, maxJam } from '../lib/template';
import { subjectById, teacherById } from '../lib/curriculum';
import { printAlias } from '../lib/aliases';
import { archiveLabel, ensureSnapshot, inlineImages, serializeBundle } from '../lib/archive';

type DocKind = 'kelas' | 'asatidzah' | 'rekap';

export default function Print() {
  const { data, updateSemester } = useStore();
  const m = useMasters();
  const sem = useSemester();
  const [kinds, setKinds] = useState<Record<DocKind, boolean>>({ kelas: true, asatidzah: false, rekap: true });
  const [showRecap, setShowRecap] = useState(true);
  const [archMsg, setArchMsg] = useState('');
  const printRef = useRef<HTMLDivElement>(null);
  const week = useMemo(() => (sem ? materializeWeek(sem.time) : null), [sem?.time]);
  if (!data || !m || !sem || !week) return <p>Pilih semester dulu.</p>;

  const rombels = [...m.rombels].sort((a, b) => a.order - b.order);
  const teachers = m.teachers.filter(t => t.type !== 'team' && t.active);
  const jamRows = maxJam(sem.time);
  const refDay = materializeDayRef(week);

  interface DayCell { day: Day; black?: boolean; tahfizh?: boolean; cell?: ScheduleCell; group?: string[] }
  const slotAt = (day: Day, jam: number) => week[day].find(s => s.jam === jam);
  const slotIdxAt = (day: Day, jam: number) => week[day].findIndex(s => s.jam === jam);

  const cellFor = (rmb: string, day: Day, jam: number) =>
    sem.schedule.find(c => c.rombelId === rmb && c.day === day && c.slotIdx === slotIdxAt(day, jam));

  const subCells = (rmb: string, jam: number): DayCell[] =>
    DAYS.map(day => {
      const slot = slotAt(day, jam);
      if (!slot) return { day, black: true };
      if (slot.kind === 'tahfizh') return { day, tahfizh: true };
      return { day, cell: cellFor(rmb, day, jam) };
    });

  const recap = (rmb: string) => {
    const tally = new Map<string, number>();
    for (const c of sem.schedule.filter(x => x.rombelId === rmb)) {
      const sid = c.variantId ?? c.subjectId;
      tally.set(sid, (tally.get(sid) ?? 0) + 1);
    }
    return [...tally.entries()].map(([sid, n]) => ({ subj: subjectById(m.subjects, sid)!, n }))
      .sort((a, b) => m.subjects.indexOf(a.subj) - m.subjects.indexOf(b.subj));
  };

  const dateLine = `${m.branding.kota}, ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}`;

  const classDoc = (r: Rombel) => {
    const lembaga = r.jenjang === 'SMP' ? m.branding.lembagaSMP : m.branding.lembagaTDP;
    const wali = r.waliKelasId ? teacherById(m.teachers, r.waliKelasId)?.name : '—';
    const rec = recap(r.id);
    const tot = rec.reduce((n, x) => n + x.n, 0);
    return (
      <div className="doc" key={r.id}>
        <div className="dochead">
          <img className="logo" src={r.jenjang === 'SMP' ? 'logo-smpit.png' : 'logo-tdp.png'} alt="" />
          <div className="titles">
            <h1>JADWAL PELAJARAN</h1>
            <h2>{lembaga}</h2>
            <h3>SEMESTER {sem.label}</h3>
          </div>
          <img className="logo" src="logo-ks.png" alt="" />
        </div>
        <table style={{ marginTop: 10 }}><tbody>
          <tr><td style={{ width: 90, whiteSpace: 'nowrap' }}><b>KELAS</b></td><td>: {r.label}</td></tr>
          <tr><td style={{ whiteSpace: 'nowrap' }}><b>WALI KELAS</b></td><td>: {wali?.toUpperCase()}</td></tr>
        </tbody></table>
        <table className="grid2" style={{ marginTop: 8 }}>
          <thead>
            <tr><th>JAM KE-</th><th>PUKUL</th>{DAYS.map(d => <th key={d}>{d === 'JUMAT' ? "JUM'AT" : d}</th>)}</tr>
          </thead>
          <tbody>
            {refDay.map((row, ri) => {
              if (row.kind === 'break')
                return (
                  <tr key={ri}>
                    <td>-</td><td>{row.start} - {row.end}</td>
                    <td colSpan={6} style={{ fontStyle: 'italic' }}>{row.label}</td>
                  </tr>
                );
              const jam = row.jam!;
              const cells = subCells(r.id, jam);
              const allTfz = cells.every(c => c.tahfizh);
              return [
                <tr key={`${ri}-s`}>
                  <td rowSpan={2}>{jam}</td>
                  <td rowSpan={2}>{row.start} - {row.end}</td>
                  {allTfz ? (
                    <td colSpan={6}><b>TAHFIZH AL-QUR'AN</b></td>
                  ) : cells.map((c, i) =>
                    c.black ? <td key={i} className="black" /> :
                    c.tahfizh ? <td key={i}><b>TAHFIZH AL-QUR'AN</b></td> :
                    <td key={i} className="subj">{c.cell ? printAlias(subjectById(m.subjects, c.cell.variantId ?? c.cell.subjectId)!) : ''}</td>,
                  )}
                </tr>,
                <tr key={`${ri}-t`} className="zx">
                  {allTfz ? (
                    <td colSpan={6}>Asatidzah Tahfizh</td>
                  ) : cells.map((c, i) =>
                    c.black ? <td key={i} className="black" /> :
                    c.tahfizh ? <td key={i}>Asatidzah Tahfizh</td> :
                    <td key={i} className="tch">{c.cell ? teacherById(m.teachers, c.cell.teacherId)?.name : ''}</td>,
                  )}
                </tr>,
              ];
            })}
          </tbody>
        </table>
        <div style={{ display: 'flex', gap: 24, marginTop: 14 }}>
          {showRecap && (
            <div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                {[rec.filter(x => x.subj.category === 'syari-arab' || x.subj.category === 'tahfidz'),
                  rec.filter(x => x.subj.category === 'umum' || x.subj.category === 'extra')].map((grp, gi) => (
                  <table className="grid2" style={{ width: 200 }} key={gi}>
                    <tbody>
                      {grp.map(x => <tr key={x.subj.id}><td style={{ textAlign: 'left' }}>{x.subj.aliases[0] ?? x.subj.name}</td><td style={{ width: 30 }}>{x.n}</td></tr>)}
                    </tbody>
                  </table>
                ))}
              </div>
              <table className="grid2" style={{ marginTop: 2 }}>
                <tbody><tr><td><b>Total</b></td><td style={{ width: 30 }}><b>{tot}</b></td></tr></tbody>
              </table>
            </div>
          )}
          <div style={{ flex: 1 }} />
          <div style={{ textAlign: 'center' }}>
            {dateLine}<br />Mengetahui,<br />Kepala {r.jenjang === 'SMP' ? "SMPIT Imam Syafi'i" : 'TDP Kampung Santri'}
            <br /><br /><br /><br />
            <u>{r.jenjang === 'SMP' ? m.branding.kepsekSMP : m.branding.kepsekTDP}</u>
          </div>
        </div>
      </div>
    );
  };

  const teacherDoc = (t: Teacher) => {
    const cells = (jam: number): DayCell[] =>
      DAYS.map(day => {
        const slot = slotAt(day, jam);
        if (!slot) return { day, black: true };
        if (slot.kind === 'tahfizh') return { day, tahfizh: true };
        const found = sem.schedule.find(c => c.day === day && c.slotIdx === slotIdxAt(day, jam) && c.teacherId === t.id);
        const group = found
          ? sem.schedule
              .filter(c => c.day === day && c.slotIdx === slotIdxAt(day, jam) && c.teacherId === t.id && c.subjectId === found.subjectId)
              .map(c => rombels.findIndex(r => r.id === c.rombelId))
              .filter(i => i >= 0)
              .sort((a, b) => a - b)
              .map(i => rombels[i].label)
          : [];
        return { day, cell: found, group };
      });
    return (
      <div className="doc" key={t.id}>
        <div className="dochead">
          <span className="logo-pair">
            <img className="logo" src="logo-smpit.png" alt="" />
            <img className="logo" src="logo-tdp.png" alt="" />
          </span>
          <div className="titles">
            <h1>JADWAL PELAJARAN</h1>
            <h2>ASATIDZAH {m.branding.pesantren.replace('PESANTREN ', '')}</h2>
            <h3>SEMESTER {sem.label}</h3>
          </div>
          <img className="logo" src="logo-ks.png" alt="" />
        </div>
        <table style={{ marginTop: 10 }}><tbody>
          <tr><td style={{ width: 90 }}><b>Ustadz(ah)</b></td><td>: {t.name}</td></tr>
        </tbody></table>
        <table className="grid2" style={{ marginTop: 8 }}>
          <thead><tr><th>JAM KE-</th><th>PUKUL</th>{DAYS.map(d => <th key={d}>{d === 'JUMAT' ? "JUM'AT" : d}</th>)}</tr></thead>
          <tbody>
            {refDay.map((row, ri) => {
              if (row.kind === 'break')
                return <tr key={ri}><td>-</td><td>{row.start} - {row.end}</td><td colSpan={6} style={{ fontStyle: 'italic' }}>{row.label}</td></tr>;
              const jam = row.jam!;
              const cs = cells(jam);
              const allTfz = cs.every(c => c.tahfizh);
              return [
                <tr key={`${ri}-s`}>
                  <td rowSpan={2}>{jam}</td><td rowSpan={2}>{row.start} - {row.end}</td>
                  {allTfz ? <td colSpan={6}><b>TAHFIZH AL-QUR'AN</b></td> :
                    cs.map((c, i) => c.black ? <td key={i} className="black" /> :
                      c.tahfizh ? <td key={i}><b>{t.duties.tahfizh ? 'TAHFIZH' : ''}</b></td> :
                      <td key={i} className="subj">{c.cell ? printAlias(subjectById(m.subjects, c.cell.variantId ?? c.cell.subjectId)!) : ''}</td>)}
                </tr>,
                <tr key={`${ri}-t`} className="zx">
                  {allTfz ? <td colSpan={6}>{t.duties.tahfizh ? `Tahfizh ${t.duties.tahfizh}` : ''}</td> :
                    cs.map((c, i) => c.black ? <td key={i} className="black" /> :
                      c.tahfizh ? <td key={i}>{t.duties.tahfizh ?? ''}</td> :
                      <td key={i} className="tch">{c.group?.length ? c.group.join(' + ') : ''}</td>)}
                </tr>,
              ];
            })}
          </tbody>
        </table>
        <div style={{ textAlign: 'center', marginTop: 28 }}>{dateLine}<br />Mengetahui,</div>
        <div className="sig" style={{ marginTop: 4 }}>
          <div>Kepala SMPIT Imam Syafi'i<br /><br /><br /><br /><u>{m.branding.kepsekSMP}</u></div>
          <div>Kepala TDP Kampung Santri<br /><br /><br /><br /><u>{m.branding.kepsekTDP}</u></div>
        </div>
      </div>
    );
  };

  // per-teacher pastel colors — deterministic by master order, only for teachers in the schedule
  const usedIds = new Set(sem.schedule.map(c => c.teacherId));
  const usedTeachers = m.teachers.filter(t => usedIds.has(t.id));
  const tColor = new Map(usedTeachers.map((t, i) => [t.id, PALETTE[i % PALETTE.length]]));

  const rekapDoc = (
    <div className="doc" key="rekap">
      <div className="dochead">
        <span className="logo-pair">
          <img className="logo" src="logo-smpit.png" alt="" />
          <img className="logo" src="logo-tdp.png" alt="" />
        </span>
        <div className="titles">
          <h1>REKAP JADWAL</h1>
          <h2>SMP-TDP</h2>
          <h3>{sem.label}</h3>
        </div>
        <img className="logo" src="logo-ks.png" alt="" />
      </div>
      <br />
      <table className="grid2 rekap">
        <tbody>
          {DAYS.map(day => {
            const lessonSlots = week[day].filter(s => s.schedulable);
            return (
              <Fragment key={day}>
                <tr className="dayhdr">
                  <th>{day === 'JUMAT' ? "JUM'AT" : day}</th>
                  {rombels.map(r => <th key={r.id}>{r.label}</th>)}
                </tr>
                {lessonSlots.map(slot => (
                  <tr key={`${day}-${slot.jam}`}>
                    <td className="time">{slot.jam}. {slot.start}–{slot.end}</td>
                    {rombels.map(r => {
                      const c = sem.schedule.find(x => x.rombelId === r.id && x.day === day && x.slotIdx === slotIdxAt(day, slot.jam!));
                      const subj = c && subjectById(m.subjects, c.variantId ?? c.subjectId);
                      const tch = c && teacherById(m.teachers, c.teacherId);
                      return (
                        <td key={r.id} className="rk" style={tch ? { background: tColor.get(tch.id) } : undefined}>
                          {c && <><div className="subj">{subj?.code}</div><div className="tk">{tch?.code}</div></>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      <div className="legend">
        {usedTeachers.map(t => (
          <span key={t.id}><i style={{ background: tColor.get(t.id) }} />{t.code} — {t.name}</span>
        ))}
      </div>
    </div>
  );

  const doArchive = async () => {
    const els = [...(printRef.current?.querySelectorAll('.doc') ?? [])] as HTMLElement[];
    if (!els.length) return;
    const meta: Pick<ArchivedDoc, 'kind' | 'title'>[] = [];
    if (kinds.kelas) rombels.forEach(r => meta.push({ kind: 'kelas', title: `Jadwal Kelas ${r.label}` }));
    if (kinds.asatidzah) teachers.forEach(t => meta.push({ kind: 'asatidzah', title: `Asatidzah — ${t.name}` }));
    if (kinds.rekap) meta.push({ kind: 'rekap', title: 'Rekap Jadwal' });
    const docs: ArchivedDoc[] = await Promise.all(
      els.slice(0, meta.length).map(async (el, i) => ({ kind: meta[i].kind, title: meta[i].title, html: await inlineImages(el) })),
    );
    const entry = { id: uid(), label: archiveLabel('Cetak Jadwal'), createdAt: new Date().toISOString(), docs, state: '' };
    updateSemester(s => {
      ensureSnapshot(s, data);
      entry.state = serializeBundle(s);
      (s.archives ??= []).push(entry);
    });
    setArchMsg(`${docs.length} dokumen diarsipkan`);
  };

  return (
    <>
      <div className="row toolbar no-print">
        <h2 style={{ marginRight: 'auto' }}>Cetak Jadwal — {sem.label}</h2>
        {(['kelas', 'asatidzah', 'rekap'] as DocKind[]).map(k => (
          <label key={k}><input type="checkbox" checked={kinds[k]} onChange={e => setKinds({ ...kinds, [k]: e.target.checked })} /> {k === 'kelas' ? `Jadwal Kelas (${rombels.length})` : k === 'asatidzah' ? `Jadwal Asatidzah (${teachers.length})` : 'Rekap'}</label>
        ))}
        <label><input type="checkbox" checked={showRecap} onChange={e => setShowRecap(e.target.checked)} /> Tabel distribusi</label>
        <button className="primary" onClick={() => window.print()}>🖨 Cetak / PDF</button>
        <button onClick={doArchive}>📦 Arsipkan</button>
        {m.frozen && <span className="tag">Master beku</span>}
        {archMsg && <span className="tag ok">{archMsg}</span>}
      </div>
      <div ref={printRef}>
        {kinds.kelas && rombels.map(classDoc)}
        {kinds.asatidzah && teachers.map(teacherDoc)}
        {kinds.rekap && rekapDoc}
      </div>
    </>
  );
}

/** Reference day sequence (SENIN) for print row layout. */
function materializeDayRef(week: Record<Day, import('../types').Slot[]>) {
  return week.SENIN;
}

/** Light pastels for the rekap's per-teacher cell backgrounds (black text stays readable). */
const PALETTE = [
  '#fde2e4', '#e2ece9', '#dbe7ff', '#f1e3f5', '#fff3d6',
  '#e4f0d0', '#fbe4d5', '#d9f0ee', '#e8e2f7', '#f7e2ee',
  '#eaf4d3', '#d0e8ff', '#ffe8cc', '#dcd9f0', '#f0f0c9',
  '#d9f2d9', '#ffd9e8', '#cdeae8', '#efe0c9', '#e8e8e8',
];
