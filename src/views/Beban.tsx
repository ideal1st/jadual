import { useState } from 'react';
import { useMasters, useSemester, useStore } from '../store';
import { bebanGuru, distribusi, distKey, guruMapel, subjectById } from '../lib/curriculum';

export default function Beban() {
  const { data } = useStore();
  const sem = useSemester();
  const m = useMasters();
  const [tab, setTab] = useState<'beban' | 'distribusi' | 'guru'>('beban');
  if (!data || !m || !sem) return <p>Pilih semester dulu.</p>;

  const rombels = [...m.rombels].sort((a, b) => a.order - b.order);
  const subjects = m.subjects;
  const teachers = m.teachers.filter(t => t.type !== 'team');
  const beban = bebanGuru(sem.assignments);
  const dist = distribusi(sem.assignments, rombels);
  const gm = guruMapel(sem, teachers, rombels);

  const tchName = (id: string) => teachers.find(t => t.id === id)?.name ?? '—';

  return (
    <>
      <div className="row">
        <h2 style={{ marginRight: 'auto' }}>Beban & Distribusi — {sem.label}</h2>
        {(['beban', 'distribusi', 'guru'] as const).map(k => (
          <button key={k} className={tab === k ? 'primary' : ''} onClick={() => setTab(k)}>
            {k === 'beban' ? 'Beban Guru' : k === 'distribusi' ? 'Distribusi Beban' : 'Guru Mapel'}
          </button>
        ))}
      </div>

      {tab === 'beban' && (
        <div className="card" style={{ overflowX: 'auto' }}>
          <table className="grid">
            <thead><tr><th>No.</th><th>Mapel</th>{teachers.map(t => <th key={t.id} className="num">{t.code}</th>)}</tr></thead>
            <tbody>
              {subjects.map((s, i) => (
                <tr key={s.id}>
                  <td className="num">{i + 1}</td><td>{s.name}</td>
                  {teachers.map(t => {
                    const v = beban.get(distKey(s.id, t.id)) ?? 0;
                    return <td key={t.id} className="num">{v || ''}</td>;
                  })}
                </tr>
              ))}
              <tr>
                <td></td><td><b>Total</b></td>
                {teachers.map(t => {
                  const tot = gm.find(g => g.teacherId === t.id)?.jjm ?? 0;
                  return <td key={t.id} className="num"><b>{tot || ''}</b></td>;
                })}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {tab === 'distribusi' && (
        <div className="card" style={{ overflowX: 'auto' }}>
          <table className="grid">
            <thead><tr><th>No.</th><th>Mapel</th>{teachers.map(t => <th key={t.id} className="num">{t.code}</th>)}</tr></thead>
            <tbody>
              {subjects.map((s, i) => (
                <tr key={s.id}>
                  <td className="num">{i + 1}</td><td>{s.name}</td>
                  {teachers.map(t => {
                    const rs = dist.get(distKey(s.id, t.id));
                    return <td key={t.id}>{rs ? rs.map(r => r.label + '.').join(' ') : ''}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'guru' && (
        <>
          {gm.filter(g => g.jjm > 0 || g.waliKelasOf || g.tahfizh || g.lughoh).map(g => (
            <div className="card" key={g.teacherId}>
              <div className="row">
                <b>{tchName(g.teacherId)}</b>
                <span className="tag">JJM {g.jjm}</span>
                {g.waliKelasOf && <span className="tag">Wali {rombels.find(r => r.id === g.waliKelasOf)?.label}</span>}
                {g.tahfizh && <span className="tag">Tahfizh {g.tahfizh}</span>}
                {g.lughoh && <span className="tag">Lughoh {g.lughoh}</span>}
                <span className="tag">Bobot {g.bobot}</span>
              </div>
              <table className="grid" style={{ marginTop: 8 }}>
                <thead><tr><th>Mapel</th><th>Kelas</th><th className="num">JP</th></tr></thead>
                <tbody>
                  {g.rows.map(r => (
                    <tr key={r.subjectId}>
                      <td>{subjectById(subjects, r.subjectId)?.name}</td>
                      <td>{r.rombels.map(x => x.label + '.').join(' ')}</td>
                      <td className="num">{r.jp}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </>
      )}
    </>
  );
}
