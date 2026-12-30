import { useEffect, useState } from 'react';
import { useMasters, useSemester, useStore } from '../store';
import { materializeWeek } from '../lib/template';
import { DAYS, Day } from '../types';
import { applyVariantTags, curriculumJP, subjectById, teacherById } from '../lib/curriculum';

export default function Pengampu() {
  const { data, updateSemester } = useStore();
  const sem = useSemester();
  const m = useMasters();
  const [addSub, setAddSub] = useState('');
  const [addRmb, setAddRmb] = useState('');
  const [addTch, setAddTch] = useState('');
  const [addJP, setAddJP] = useState(1);
  const [pinMenu, setPinMenu] = useState<{ subjectId: string; rombelId: string; x: number; y: number } | null>(null);
  const [pinDay, setPinDay] = useState<Day>('SABTU');
  const [pinSlot, setPinSlot] = useState(-1);
  const [varMenu, setVarMenu] = useState<{ subjectId: string; rombelId: string; x: number; y: number } | null>(null);
  const [varSub, setVarSub] = useState('');
  const [varN, setVarN] = useState(1);

  useEffect(() => {
    const menu = pinMenu ?? varMenu;
    if (!menu) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') { setPinMenu(null); setVarMenu(null); } };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [pinMenu, varMenu]);

  if (!data || !m || !sem) return <p>Pilih semester dulu.</p>;

  const week = materializeWeek(sem.time);

  const rombels = [...m.rombels].sort((a, b) => a.order - b.order);
  const teachers = m.teachers.filter(t => t.active);
  const extras = m.subjects.filter(s => s.category === 'extra');
  const subOrder = new Map(m.subjects.map((s, i) => [s.id, i]));

  const listFor = (rid: string) =>
    sem.assignments
      .filter(a => a.rombelId === rid)
      .sort((a, b) => (subOrder.get(a.subjectId) ?? 99) - (subOrder.get(b.subjectId) ?? 99));

  const hasCurr = Object.values(sem.curriculum).some(row => Object.values(row).some(v => v > 0));

  const unstaffed = (rid: string) =>
    m.subjects.filter(s => s.category !== 'extra' && curriculumJP(sem, s.id, rid) > 0 &&
      !sem.assignments.some(a => a.subjectId === s.id && a.rombelId === rid));

  const setTeacher = (a: { subjectId: string; rombelId: string }, tid: string) =>
    updateSemester(s => {
      const x = s.assignments.find(z => z.subjectId === a.subjectId && z.rombelId === a.rombelId);
      if (x) x.teacherId = tid;
    });

  const setJP = (a: { subjectId: string; rombelId: string }, jp: number) =>
    updateSemester(s => {
      const x = s.assignments.find(z => z.subjectId === a.subjectId && z.rombelId === a.rombelId);
      if (x) x.jp = Math.max(1, jp);
    });

  const removeAsg = (a: { subjectId: string; rombelId: string }) =>
    updateSemester(s => {
      s.assignments = s.assignments.filter(z => !(z.subjectId === a.subjectId && z.rombelId === a.rombelId));
      s.schedule = s.schedule.filter(c => !(c.subjectId === a.subjectId && c.rombelId === a.rombelId));
    });

  const setVariants = (a: { subjectId: string; rombelId: string }, vars: { subjectId: string; n: number }[]) =>
    updateSemester(s => {
      const x = s.assignments.find(z => z.subjectId === a.subjectId && z.rombelId === a.rombelId);
      if (!x) return;
      if (vars.length) x.variants = vars; else delete x.variants;
      applyVariantTags(s);
    });

  const variantOpts = (sid: string) => m.subjects.filter(v => v.variantOf === sid);

  const setPins = (a: { subjectId: string; rombelId: string }, pins: { day: Day; slotIdx: number }[]) =>
    updateSemester(s => {
      const x = s.assignments.find(z => z.subjectId === a.subjectId && z.rombelId === a.rombelId);
      if (!x) return;
      if (pins.length) x.pinnedSlots = pins;
      else delete x.pinnedSlots;
    });

  const addExtra = () => {
    if (!addSub || !addRmb || !addTch) return;
    updateSemester(s => {
      if (!s.assignments.some(a => a.subjectId === addSub && a.rombelId === addRmb))
        s.assignments.push({ subjectId: addSub, rombelId: addRmb, teacherId: addTch, jp: addJP });
    });
  };

  return (
    <>
      <h2>Pengampu — {sem.label}</h2>
      <p className="mut">Daftar vertikal per rombel (No. | Kelas | Mapel | Nama) — sumber untuk Scheduler. Baris extra (Jurnal, TIK, …) ditambahkan di bawah.</p>
      {!hasCurr && (
        <p className="need" style={{ display: 'inline-block' }}>
          ⚠ Kurikulum masih kosong — isi di <b>Struktur Kurikulum</b>, atau impor Excel / tempel TSV di halaman Semester.
        </p>
      )}

      <div className="card row">
        <select value={addSub} onChange={e => setAddSub(e.target.value)}>
          <option value="">Mapel extra…</option>
          {extras.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select value={addRmb} onChange={e => setAddRmb(e.target.value)}>
          <option value="">Kelas…</option>
          {rombels.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
        </select>
        <select value={addTch} onChange={e => setAddTch(e.target.value)}>
          <option value="">Guru…</option>
          {teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <input type="text" className="jp" value={addJP} onChange={e => setAddJP(+e.target.value || 1)} title="JP" />
        <button className="sm primary" onClick={addExtra}>+ Tambah extra</button>
      </div>

      <div className="row" style={{ alignItems: 'flex-start' }}>
        {rombels.map(r => (
          <div className="card" key={r.id} style={{ minWidth: 330, flex: '0 0 auto' }}>
            <h3>{r.label}</h3>
            <table className="grid">
              <thead><tr><th className="num">No.</th><th>Mapel</th><th>Nama</th><th className="num">JP</th><th>Aksi</th></tr></thead>
              <tbody>
                {listFor(r.id).map((a, i) => {
                  const subj = subjectById(m.subjects, a.subjectId);
                  const extra = subj?.category === 'extra';
                  const tch = teacherById(m.teachers, a.teacherId);
                  const staleTch = a.teacherId && (!tch || !tch.active);
                  return (
                    <tr key={a.subjectId}>
                      <td className="num">{i + 1}</td>
                      <td>{subj?.aliases[0] ?? subj?.name} {extra && <span className="tag">extra</span>}</td>
                      <td>
                        <select value={a.teacherId} onChange={e => setTeacher(a, e.target.value)} className={staleTch ? 'bad' : ''}>
                          <option value="">—</option>
                          {teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                          {staleTch && <option value={a.teacherId}>{tch?.name ?? a.teacherId} (nonaktif)</option>}
                        </select>
                      </td>
                      <td className="num">{extra
                        ? <input className="jp" type="text" value={a.jp} onChange={e => setJP(a, +e.target.value)} />
                        : <b>{curriculumJP(sem, a.subjectId, r.id)}</b>}</td>
                      <td className="num" style={{ whiteSpace: 'nowrap' }}>
                        {variantOpts(a.subjectId).length > 0 && (
                          <button className={`sm${a.variants?.length ? ' primary' : ''}`}
                            title={a.variants?.length
                              ? `Varian: ${a.variants.map(v => `${v.n}×${subjectById(m.subjects, v.subjectId)?.code ?? '?'}`).join(', ')}`
                              : 'Pecah nama — sebagian JP tampil dgn nama lain'}
                            onClick={e => { e.stopPropagation(); setVarSub(''); setVarN(1); setVarMenu({ subjectId: a.subjectId, rombelId: a.rombelId, x: e.clientX, y: e.clientY }); }}>🏷</button>
                        )}
                        {extra && <button className={`sm${a.pinnedSlots?.length ? ' primary' : ''}`}
                          title={a.pinnedSlots?.length ? `Ter-pin (${a.pinnedSlots.length}) — klik untuk atur` : 'Atur pin slot'}
                          onClick={e => { e.stopPropagation(); setPinDay('SABTU'); setPinSlot(-1); setPinMenu({ subjectId: a.subjectId, rombelId: a.rombelId, x: e.clientX, y: e.clientY }); }}>📌</button>}
                        {extra && <button className="sm danger" onClick={() => removeAsg(a)}>×</button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td></td>
                  <td><b>Total</b> <span className="mut">({listFor(r.id).length} mapel)</span></td>
                  <td></td>
                  <td className="num"><b>{listFor(r.id).reduce((n, a) =>
                    n + (subjectById(m.subjects, a.subjectId)?.category === 'extra'
                      ? a.jp
                      : curriculumJP(sem, a.subjectId, r.id)), 0)}</b></td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
            {unstaffed(r.id).length > 0 && (
              <div className="need" style={{ marginTop: 6 }}>
                ⚠ {unstaffed(r.id).length} mapel belum ada guru: {unstaffed(r.id).map(s => s.code).join(', ')}
              </div>
            )}
          </div>
        ))}
      </div>

      {pinMenu && (() => {
        const a = sem.assignments.find(x => x.subjectId === pinMenu.subjectId && x.rombelId === pinMenu.rombelId);
        if (!a) return null;
        const pins = a.pinnedSlots ?? [];
        const daySlots = week[pinDay].map((s, i) => ({ s, i })).filter(x => x.s.kind === 'lesson');
        const lbl = (d: Day, si: number) => {
          const sl = week[d][si];
          return `${d === 'JUMAT' ? "JUM'AT" : d} jam ${sl?.jam ?? '?'} (${sl?.start}–${sl?.end})`;
        };
        return (
          <>
            <div style={{ position: 'fixed', inset: 0, zIndex: 40 }} onClick={() => setPinMenu(null)} />
            <div className="card" style={{
              position: 'fixed', zIndex: 50, width: 330,
              left: Math.max(8, Math.min(pinMenu.x, window.innerWidth - 350)),
              top: Math.max(8, Math.min(pinMenu.y, window.innerHeight - 300)),
              border: '2px solid var(--green-2)', boxShadow: '0 8px 28px rgba(0,0,0,.25)',
            }}>
              <div className="row">
                <b>📌 Pin — {subjectById(m.subjects, a.subjectId)?.name} ({rombels.find(r => r.id === a.rombelId)?.label})</b>
                <button className="sm" onClick={() => setPinMenu(null)}>tutup</button>
              </div>
              {pins.length === 0 && <p className="mut" style={{ margin: '6px 0' }}>Belum ada pin.</p>}
              {pins.map((p, k) => (
                <div className="row" key={k} style={{ justifyContent: 'space-between', margin: '4px 0' }}>
                  <span>{lbl(p.day, p.slotIdx)}</span>
                  <button className="sm danger" onClick={() => setPins(a, pins.filter((_, j) => j !== k))}>×</button>
                </div>
              ))}
              <div className="row" style={{ marginTop: 8 }}>
                <select value={pinDay} onChange={e => { setPinDay(e.target.value as Day); setPinSlot(-1); }}>
                  {DAYS.map(d => <option key={d} value={d}>{d === 'JUMAT' ? "JUM'AT" : d}</option>)}
                </select>
                <select value={pinSlot} onChange={e => setPinSlot(+e.target.value)}>
                  <option value={-1}>Jam…</option>
                  {daySlots.map(x => <option key={x.i} value={x.i}>jam {x.s.jam} ({x.s.start}–{x.s.end})</option>)}
                </select>
                <button className="sm primary" disabled={pinSlot < 0 || pins.some(p => p.day === pinDay && p.slotIdx === pinSlot)}
                  onClick={() => { setPins(a, [...pins, { day: pinDay, slotIdx: pinSlot }]); setPinSlot(-1); }}>+ Pin</button>
              </div>
            </div>
          </>
        );
      })()}

      {varMenu && (() => {
        const a = sem.assignments.find(x => x.subjectId === varMenu.subjectId && x.rombelId === varMenu.rombelId);
        if (!a) return null;
        const vars = a.variants ?? [];
        const opts = variantOpts(a.subjectId).filter(v => !vars.some(x => x.subjectId === v.id));
        return (
          <>
            <div style={{ position: 'fixed', inset: 0, zIndex: 40 }} onClick={() => setVarMenu(null)} />
            <div className="card" style={{
              position: 'fixed', zIndex: 50, width: 330,
              left: Math.max(8, Math.min(varMenu.x, window.innerWidth - 350)),
              top: Math.max(8, Math.min(varMenu.y, window.innerHeight - 300)),
              border: '2px solid var(--green-2)', boxShadow: '0 8px 28px rgba(0,0,0,.25)',
            }}>
              <div className="row">
                <b>🏷 Varian — {subjectById(m.subjects, a.subjectId)?.name} ({rombels.find(r => r.id === a.rombelId)?.label})</b>
                <button className="sm" onClick={() => setVarMenu(null)}>tutup</button>
              </div>
              <p className="mut" style={{ margin: '6px 0', fontSize: 11 }}>
                Sebagian JP tampil di jadwal dengan nama lain — kuota tetap dihitung ke mapel ini.
              </p>
              {vars.length === 0 && <p className="mut" style={{ margin: '6px 0' }}>Belum ada varian.</p>}
              {vars.map((v, k) => (
                <div className="row" key={k} style={{ justifyContent: 'space-between', margin: '4px 0' }}>
                  <span>{subjectById(m.subjects, v.subjectId)?.name} × {v.n} JP</span>
                  <button className="sm danger" onClick={() => setVariants(a, vars.filter((_, j) => j !== k))}>×</button>
                </div>
              ))}
              <div className="row" style={{ marginTop: 8 }}>
                <select value={varSub} onChange={e => setVarSub(e.target.value)}>
                  <option value="">Varian…</option>
                  {opts.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
                </select>
                <input type="number" className="jp" min={1} max={a.jp} value={varN}
                  onChange={e => setVarN(Math.max(1, Math.min(a.jp, +e.target.value || 1)))} />
                <button className="sm primary" disabled={!varSub || varN < 1}
                  onClick={() => { setVariants(a, [...vars, { subjectId: varSub, n: varN }]); setVarSub(''); setVarN(1); }}>＋</button>
              </div>
            </div>
          </>
        );
      })()}
    </>
  );
}
