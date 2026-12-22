import { useState } from 'react';
import { useMasters, useSemester, useStore } from '../store';
import { lessonSlotIndexes } from '../lib/template';
import { subjectById } from '../lib/curriculum';

export default function Pengampu() {
  const { data, updateSemester } = useStore();
  const sem = useSemester();
  const m = useMasters();
  const [addSub, setAddSub] = useState('');
  const [addRmb, setAddRmb] = useState('');
  const [addTch, setAddTch] = useState('');
  const [addJP, setAddJP] = useState(1);
  if (!data || !m || !sem) return <p>Pilih semester dulu.</p>;

  const rombels = [...m.rombels].sort((a, b) => a.order - b.order);
  const teachers = m.teachers.filter(t => t.active);
  const extras = m.subjects.filter(s => s.category === 'extra');
  const subOrder = new Map(m.subjects.map((s, i) => [s.id, i]));

  const listFor = (rid: string) =>
    sem.assignments
      .filter(a => a.rombelId === rid)
      .sort((a, b) => (subOrder.get(a.subjectId) ?? 99) - (subOrder.get(b.subjectId) ?? 99));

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

  const pinSabtu = (a: { subjectId: string; rombelId: string }) =>
    updateSemester(s => {
      const last = lessonSlotIndexes(s.time).SABTU.at(-1)!;
      const x = s.assignments.find(z => z.subjectId === a.subjectId && z.rombelId === a.rombelId);
      if (x) x.pinnedSlots = [{ day: 'SABTU', slotIdx: last }];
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
              <thead><tr><th className="num">No.</th><th>Mapel</th><th>Nama</th><th className="num">JP</th><th></th></tr></thead>
              <tbody>
                {listFor(r.id).map((a, i) => {
                  const subj = subjectById(m.subjects, a.subjectId);
                  const extra = subj?.category === 'extra';
                  return (
                    <tr key={a.subjectId}>
                      <td className="num">{i + 1}</td>
                      <td>{subj?.aliases[0] ?? subj?.name} {extra && <span className="tag">extra</span>}</td>
                      <td>
                        <select value={a.teacherId} onChange={e => setTeacher(a, e.target.value)}>
                          <option value="">—</option>
                          {teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                        </select>
                      </td>
                      <td className="num"><input className="jp" type="text" value={a.jp} onChange={e => setJP(a, +e.target.value)} /></td>
                      <td className="num" style={{ whiteSpace: 'nowrap' }}>
                        {extra && <button className="sm" title="Pin ke Sabtu slot terakhir" onClick={() => pinSabtu(a)}>📌</button>}
                        {extra && <button className="sm danger" onClick={() => removeAsg(a)}>×</button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </>
  );
}
