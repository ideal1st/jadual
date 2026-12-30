import { useRef, useState } from 'react';
import { useMasters, useSemester, useStore } from '../store';
import { ArchivedDoc, uid } from '../types';
import { categoryBreakdown, curriculumJP, reconcileAssignments } from '../lib/curriculum';
import { titleCase } from '../lib/aliases';
import { archiveLabel, ensureSnapshot, inlineImages, serializeBundle } from '../lib/archive';

export default function Struktur() {
  const { data, updateSemester } = useStore();
  const m = useMasters();
  const sem = useSemester();
  const [archMsg, setArchMsg] = useState('');
  const docRef = useRef<HTMLDivElement>(null);
  if (!data || !m || !sem) return <p>Pilih semester dulu di menu Semester.</p>;

  const rombels = [...m.rombels].sort((a, b) => a.order - b.order);
  const subjects = m.subjects.filter(s => s.category !== 'extra');

  const setJP = (sid: string, rid: string, v: number) =>
    updateSemester(s => {
      if (!s.curriculum[sid]) s.curriculum[sid] = {};
      s.curriculum[sid][rid] = v;
      reconcileAssignments(s, m.subjects, { subjectId: sid, rombelId: rid });
    });

  const totals = rombels.map(r =>
    subjects.reduce((n, s) => n + curriculumJP(sem, s.id, r.id), 0));

  const doArchive = async () => {
    const el = docRef.current?.querySelector('.doc') as HTMLElement | null;
    if (!el) return;
    const docs: ArchivedDoc[] = [{ kind: 'struktur', title: `Struktur Kurikulum ${sem.label}`, html: await inlineImages(el) }];
    const entry = { id: uid(), label: archiveLabel('Struktur Kurikulum'), createdAt: new Date().toISOString(), docs, state: '' };
    updateSemester(s => {
      ensureSnapshot(s, data);
      entry.state = serializeBundle(s);
      (s.archives ??= []).push(entry);
    });
    setArchMsg('Dokumen approval diarsipkan');
  };

  return (
    <>
      <div className="row toolbar">
        <h2 style={{ marginRight: 'auto' }}>Struktur Kurikulum — {sem.label}</h2>
        <button onClick={() => {
          document.body.classList.add('printing-doc');
          const off = () => { document.body.classList.remove('printing-doc'); window.removeEventListener('afterprint', off); };
          window.addEventListener('afterprint', off);
          window.print();
        }}>Cetak untuk approval</button>
        <button onClick={doArchive}>📦 Arsipkan</button>
        {m.frozen && <span className="tag">Master beku</span>}
        {archMsg && <span className="tag ok">{archMsg}</span>}
      </div>

      <div className="card" style={{ overflowX: 'auto' }}>
        <table className="grid">
          <thead>
            <tr><th>No.</th><th>Mapel</th>{rombels.map(r => <th key={r.id} className="num">{r.label}</th>)}</tr>
          </thead>
          <tbody>
            {subjects.map((s, i) => (
              <tr key={s.id} className={rombels.every(r => !curriculumJP(sem, s.id, r.id)) ? 'zero' : ''}>
                <td className="num">{i + 1}</td>
                <td>{s.name}</td>
                {rombels.map(r => (
                  <td key={r.id} className="num">
                    <input className="jp" type="text" value={curriculumJP(sem, s.id, r.id)}
                      onChange={e => setJP(s.id, r.id, Math.max(0, +e.target.value || 0))} />
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <td></td><td><b>Total JP</b></td>
              {rombels.map((r, i) => (
                <td key={r.id} className={`num ${totals[i] === 44 ? 'ok' : 'bad'}`}><b>{totals[i]}</b></td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      <div className="card">
        <h3>Komposisi (%)</h3>
        <table className="grid">
          <thead><tr><th>Kategori</th>{rombels.map(r => <th key={r.id} className="num">{r.label}</th>)}</tr></thead>
          <tbody>
            {(['syari-arab', 'tahfidz', 'umum'] as const).map(cat => (
              <tr key={cat}>
                <td>{{ 'syari-arab': "Syar'i & B. Arab", tahfidz: 'Tahfidz', umum: 'Umum' }[cat]}</td>
                {rombels.map(r => (
                  <td key={r.id} className="num">{categoryBreakdown(sem, subjects, r.id)[cat].toFixed(1)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* approval printout */}
      <div className="print-area" ref={docRef}>
        <div className="doc">
          <div className="dochead">
            <span className="logo-pair">
              <img className="logo" src="logo-smpit.png" alt="" />
              <img className="logo" src="logo-tdp.png" alt="" />
            </span>
            <div className="titles">
              <h1>STRUKTUR KURIKULUM</h1>
              <h2>{m.branding.lembagaSMP} – {m.branding.lembagaTDP}</h2>
              <h3>SEMESTER {sem.label}</h3>
            </div>
            <img className="logo" src="logo-ks.png" alt="" />
          </div>
          <br />
          <table className="grid2">
            <thead>
              <tr><th>No.</th><th>Mapel</th>{rombels.map(r => <th key={r.id}>{r.label}</th>)}</tr>
            </thead>
            <tbody>
              {subjects.map((s, i) => (
                <tr key={s.id}>
                  <td>{i + 1}</td><td style={{ textAlign: 'left' }}>{s.name}</td>
                  {rombels.map(r => <td key={r.id}>{curriculumJP(sem, s.id, r.id) || ''}</td>)}
                </tr>
              ))}
              <tr><td></td><td><b>Total</b></td>{totals.map((t, i) => <td key={i}><b>{t}</b></td>)}</tr>
            </tbody>
          </table>
          <div style={{ textAlign: 'center', marginTop: 28 }}>{m.branding.kota}, ………………</div>
          <div className="sig" style={{ marginTop: 4 }}>
            <div><br />Kepala Divisi Kurikulum<br /><br /><br /><br /><u>…………………………</u></div>
            <div>Mengetahui,<br />Pengasuh {titleCase(m.branding.pesantren)}<br /><br /><br /><br /><u>…………………………</u></div>
          </div>
        </div>
      </div>
    </>
  );
}
