import { useMasters, useSemester, useStore } from '../store';
import { curriculumJP, subjectById, teacherById } from '../lib/curriculum';

export default function Formasi() {
  const { data, updateSemester } = useStore();
  const sem = useSemester();
  const m = useMasters();
  if (!data || !m || !sem) return <p>Pilih semester dulu.</p>;

  const rombels = [...m.rombels].sort((a, b) => a.order - b.order);
  const subjects = m.subjects.filter(s => s.category !== 'extra');
  const teachers = m.teachers.filter(t => t.active);

  const getAsg = (sid: string, rid: string) =>
    sem.assignments.find(a => a.subjectId === sid && a.rombelId === rid);

  const setTeacher = (sid: string, rid: string, tid: string) =>
    updateSemester(s => {
      const jp = s.curriculum[sid]?.[rid] ?? 0;
      const i = s.assignments.findIndex(a => a.subjectId === sid && a.rombelId === rid);
      if (!tid || jp <= 0) { if (i >= 0) s.assignments.splice(i, 1); return; }
      if (i >= 0) { s.assignments[i].teacherId = tid; s.assignments[i].jp = jp; }
      else s.assignments.push({ subjectId: sid, rombelId: rid, teacherId: tid, jp });
    });

  // per-teacher totals
  const tchTotal = (tid: string) => sem.assignments.filter(a => a.teacherId === tid).reduce((n, a) => n + a.jp, 0);

  return (
    <>
      <h2>Formasi Guru — {sem.label}</h2>
      <p className="mut">Pilih guru per (mapel × rombel). JP diambil dari Struktur Kurikulum; extra (Jurnal, TIK, dst.) diatur di sheet Pengampu.</p>
      <div className="card" style={{ overflowX: 'auto' }}>
        <table className="grid">
          <thead>
            <tr>
              <th rowSpan={2}>No.</th><th rowSpan={2}>Mapel</th>
              {rombels.map(r => <th key={r.id} colSpan={2} className="num">{r.label}</th>)}
            </tr>
            <tr>{rombels.map(r => <th key={r.id} colSpan={2} className="num">Guru | JP</th>)}</tr>
          </thead>
          <tbody>
            {subjects.map((s, i) => (
              <tr key={s.id} className={rombels.every(r => !curriculumJP(sem, s.id, r.id)) ? 'zero' : ''}>
                <td className="num">{i + 1}</td><td>{s.name}</td>
                {rombels.map(r => {
                  const jp = curriculumJP(sem, s.id, r.id);
                  const a = getAsg(s.id, r.id);
                  const tch = a ? teacherById(m.teachers, a.teacherId) : undefined;
                  const staleTch = !!a?.teacherId && (!tch || !tch.active);
                  return (
                    <td key={r.id} colSpan={2} className={jp === 0 ? 'zero' : ''}>
                      {jp > 0 && (
                        <span className={`row${a?.teacherId ? '' : ' need'}`} style={{ gap: 4 }}>
                          <select value={a?.teacherId ?? ''} style={{ maxWidth: 150 }} className={staleTch ? 'bad' : ''}
                            onChange={e => setTeacher(s.id, r.id, e.target.value)}>
                            <option value="">—</option>
                            {teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                            {staleTch && <option value={a!.teacherId}>{tch?.name ?? a!.teacherId} (nonaktif)</option>}
                          </select>
                          <b>{jp}</b>
                          {a?.variants?.length ? (
                            <span className="tag" title="Sebagian JP tampil dgn nama lain di jadwal">
                              {a.variants.map(v => `+${v.n} ${subjectById(m.subjects, v.subjectId)?.code ?? '?'}`).join(' ')}
                            </span>
                          ) : null}
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <h3>Total JP per guru</h3>
        <div className="row">
          {teachers.filter(t => tchTotal(t.id) > 0).map(t => (
            <span key={t.id} className="tag">{t.code}: {tchTotal(t.id)}</span>
          ))}
        </div>
      </div>
    </>
  );
}
