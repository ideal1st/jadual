import { Fragment, useState } from 'react';
import { useStore } from '../store';
import { DAYS, Day, Subject, Teacher, Rombel, uid } from '../types';

const CATS: Subject['category'][] = ['syari-arab', 'tahfidz', 'umum', 'extra'];

/** "1-4, 6" → [1,2,3,4,6]; empty → undefined */
const parseJams = (t: string): number[] | undefined => {
  const out = new Set<number>();
  for (const part of t.split(/[,\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:-(\d+))?$/);
    if (!m) continue;
    const a = +m[1], b = m[2] ? +m[2] : a;
    for (let i = Math.min(a, b); i <= Math.max(a, b); i++) out.add(i);
  }
  return out.size ? [...out].sort((x, y) => x - y) : undefined;
};

const jamsText = (s: Subject) => (s.allowedJams ?? []).join(',');

export default function MasterData() {
  const { data, update } = useStore();
  const [open, setOpen] = useState<string | null>(null);
  const [jamDraft, setJamDraft] = useState<Record<string, string>>({});
  if (!data) return null;

  const updSubject = (id: string, fn: (s: Subject) => void) =>
    update(d => { const s = d.subjects.find(x => x.id === id); if (s) fn(s); });

  return (
    <>
      <h2>Data Master</h2>

      <div className="card">
        <h3>Mata Pelajaran</h3>
        <table className="grid">
          <thead><tr><th>Kode</th><th>Nama</th><th>Alias (koma)</th><th>Arab</th><th>Kategori</th><th className="num" title="Ukuran blok preferensi">Blok</th><th className="num" title="Boleh dipecah jadi beberapa blok">Split</th><th className="num" title="Ukuran blok minimum (sisa < min digabung ke blok terakhir)">Min</th><th className="num" title="Boleh digabung lintas rombel dalam satu slot (mis. Penjas, TIK)">Gabung</th><th></th><th></th></tr></thead>
          <tbody>
            {data.subjects.map(s => (
              <Fragment key={s.id}>
              <tr>
                <td style={{ width: 60 }}><input type="text" value={s.code} onChange={e => update(d => { d.subjects.find(x => x.id === s.id)!.code = e.target.value; })} /></td>
                <td><input type="text" value={s.name} onChange={e => update(d => { d.subjects.find(x => x.id === s.id)!.name = e.target.value; })} /></td>
                <td><input type="text" value={s.aliases.join(', ')} onChange={e => update(d => { d.subjects.find(x => x.id === s.id)!.aliases = e.target.value.split(',').map(x => x.trim()).filter(Boolean); })} /></td>
                <td style={{ width: 130 }}><input type="text" dir="rtl" value={s.nameAr ?? ''} onChange={e => update(d => { d.subjects.find(x => x.id === s.id)!.nameAr = e.target.value || undefined; })} /></td>
                <td style={{ width: 110 }}>
                  <select value={s.category} onChange={e => update(d => { d.subjects.find(x => x.id === s.id)!.category = e.target.value as Subject['category']; })}>
                    {CATS.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </td>
                <td className="num"><input className="jp" type="text" value={s.preferredBlock} onChange={e => update(d => { d.subjects.find(x => x.id === s.id)!.preferredBlock = +e.target.value || 2; })} /></td>
                <td className="num"><input type="checkbox" checked={s.splittable !== false} onChange={e => updSubject(s.id, x => { x.splittable = e.target.checked ? undefined : false; })} /></td>
                <td className="num"><input className="jp" type="text" value={s.minBlock ?? ''} placeholder="1" onChange={e => updSubject(s.id, x => { x.minBlock = +e.target.value > 1 ? +e.target.value : undefined; })} /></td>
                <td className="num"><input type="checkbox" checked={!!s.jointOk} onChange={e => update(d => { d.subjects.find(x => x.id === s.id)!.jointOk = e.target.checked; })} /></td>
                <td><button className="sm" title="Pasangan & hari/jam" onClick={() => setOpen(open === s.id ? null : s.id)}>⚙</button></td>
                <td><button className="sm danger" onClick={() => update(d => { d.subjects = d.subjects.filter(x => x.id !== s.id); })}>×</button></td>
              </tr>
              {open === s.id && (
                <tr><td colSpan={11} style={{ background: '#f6faf8' }}>
                  <div className="row" style={{ alignItems: 'flex-start', gap: 24 }}>
                    <div>
                      <div className="mut" style={{ marginBottom: 4 }}>Hari diizinkan (kosongkan semua = semua hari)</div>
                      <div className="row">
                        {DAYS.map(d => (
                          <label key={d} className="mut">
                            <input type="checkbox"
                              checked={(s.allowedDays ?? DAYS).includes(d)}
                              onChange={e => updSubject(s.id, x => {
                                const cur = new Set(x.allowedDays ?? DAYS);
                                e.target.checked ? cur.add(d) : cur.delete(d);
                                x.allowedDays = cur.size === DAYS.length || cur.size === 0 ? undefined : [...cur] as Day[];
                              })} /> {d}
                          </label>
                        ))}
                      </div>
                      <div className="row" style={{ marginTop: 6 }}>
                        <label className="mut">Jam diizinkan (mis. 1-4 atau 1,3,5; kosong = semua)</label>
                        <input style={{ width: 110 }}
                          value={jamDraft[s.id] ?? jamsText(s)}
                          onChange={e => setJamDraft({ ...jamDraft, [s.id]: e.target.value })}
                          onBlur={e => updSubject(s.id, x => { x.allowedJams = parseJams(e.target.value); })} />
                      </div>
                      <div className="row" style={{ marginTop: 6 }}>
                        <label className="mut" title="Mapel ini menggantikan label parent di jadwal — tanpa JP sendiri (mis. IKP-PKM → IKP)">Varian dari</label>
                        <select value={s.variantOf ?? ''}
                          onChange={e => updSubject(s.id, x => { x.variantOf = e.target.value || undefined; })}>
                          <option value="">—</option>
                          {data.subjects.filter(p => p.id !== s.id && !p.variantOf)
                            .map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                      </div>
                    </div>
                    {s.jointOk && (
                      <div>
                        <div className="mut" style={{ marginBottom: 4 }}>Pasangan gabungan (soft — solver mengusahakan slot yang sama)</div>
                        {(s.jointPairs ?? []).map((g, gi) => (
                          <div className="row" key={gi}>
                            {data.rombels.map(r => (
                              <label key={r.id} className="mut">
                                <input type="checkbox" checked={g.includes(r.id)}
                                  onChange={e => updSubject(s.id, x => {
                                    const grp = [...(x.jointPairs?.[gi] ?? [])];
                                    e.target.checked ? grp.push(r.id) : grp.splice(grp.indexOf(r.id), 1);
                                    const pairs = [...(x.jointPairs ?? [])]; pairs[gi] = grp;
                                    x.jointPairs = pairs;
                                  })} /> {r.label}
                              </label>
                            ))}
                            <button className="sm danger" onClick={() => updSubject(s.id, x => {
                              x.jointPairs = (x.jointPairs ?? []).filter((_, i) => i !== gi);
                              if (!x.jointPairs.length) x.jointPairs = undefined;
                            })}>×</button>
                          </div>
                        ))}
                        <button className="sm" onClick={() => updSubject(s.id, x => { x.jointPairs = [...(x.jointPairs ?? []), []]; })}>+ grup pasangan</button>
                      </div>
                    )}
                  </div>
                </td></tr>
              )}
              </Fragment>
            ))}
          </tbody>
        </table>
        <button className="sm" style={{ marginTop: 8 }} onClick={() => update(d => { d.subjects.push({ id: uid(), code: 'NEW', name: 'Mapel baru', aliases: [], category: 'umum', preferredBlock: 2 }); })}>+ Mapel</button>
      </div>

      <div className="card">
        <h3>Asatidzah</h3>
        <table className="grid">
          <thead><tr><th>Kode</th><th>Nama</th><th>Tipe</th><th>Wali Kelas</th><th>Tahfizh</th><th>Lughoh</th><th className="num">Aktif</th><th></th></tr></thead>
          <tbody>
            {data.teachers.map(t => (
              <tr key={t.id}>
                <td style={{ width: 60 }}><input type="text" value={t.code} onChange={e => update(d => { d.teachers.find(x => x.id === t.id)!.code = e.target.value; })} /></td>
                <td><input type="text" value={t.name} onChange={e => update(d => { d.teachers.find(x => x.id === t.id)!.name = e.target.value; })} /></td>
                <td style={{ width: 100 }}>
                  <select value={t.type} onChange={e => update(d => { d.teachers.find(x => x.id === t.id)!.type = e.target.value as Teacher['type']; })}>
                    <option value="ustadz">Ustadz</option><option value="ustadzah">Ustadzah</option><option value="team">Tim</option>
                  </select>
                </td>
                <td style={{ width: 110 }}>
                  <select value={t.waliKelasOf ?? ''} onChange={e => update(d => { d.teachers.find(x => x.id === t.id)!.waliKelasOf = e.target.value || undefined; })}>
                    <option value="">—</option>
                    {data.rombels.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
                  </select>
                </td>
                <td style={{ width: 90 }}><input type="text" value={t.duties.tahfizh ?? ''} onChange={e => update(d => { d.teachers.find(x => x.id === t.id)!.duties.tahfizh = e.target.value || undefined; })} /></td>
                <td style={{ width: 90 }}><input type="text" value={t.duties.lughoh ?? ''} onChange={e => update(d => { d.teachers.find(x => x.id === t.id)!.duties.lughoh = e.target.value || undefined; })} /></td>
                <td className="num"><input type="checkbox" checked={t.active} onChange={e => update(d => { d.teachers.find(x => x.id === t.id)!.active = e.target.checked; })} /></td>
                <td><button className="sm danger" onClick={() => update(d => { d.teachers = d.teachers.filter(x => x.id !== t.id); })}>×</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <button className="sm" style={{ marginTop: 8 }} onClick={() => update(d => { d.teachers.push({ id: uid(), code: 'NEW', name: 'Guru baru', type: 'ustadz', duties: {}, active: true }); })}>+ Guru</button>
      </div>

      <div className="card">
        <h3>Rombel</h3>
        <table className="grid">
          <thead><tr><th>Label</th><th>Jenjang</th><th>Tingkat</th><th>Wali Kelas</th><th className="num">Urut</th><th></th></tr></thead>
          <tbody>
            {data.rombels.map(r => (
              <tr key={r.id}>
                <td style={{ width: 80 }}><input type="text" value={r.label} onChange={e => update(d => { d.rombels.find(x => x.id === r.id)!.label = e.target.value; })} /></td>
                <td style={{ width: 90 }}>
                  <select value={r.jenjang} onChange={e => update(d => { d.rombels.find(x => x.id === r.id)!.jenjang = e.target.value as Rombel['jenjang']; })}>
                    <option>SMP</option><option>TDP</option>
                  </select>
                </td>
                <td style={{ width: 80 }}><input type="text" value={r.tingkat} onChange={e => update(d => { d.rombels.find(x => x.id === r.id)!.tingkat = e.target.value; })} /></td>
                <td style={{ width: 170 }}>
                  <select value={r.waliKelasId ?? ''} onChange={e => update(d => { d.rombels.find(x => x.id === r.id)!.waliKelasId = e.target.value || undefined; })}>
                    <option value="">—</option>
                    {data.teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                  </select>
                </td>
                <td className="num"><input className="jp" type="text" value={r.order} onChange={e => update(d => { d.rombels.find(x => x.id === r.id)!.order = +e.target.value || 0; })} /></td>
                <td><button className="sm danger" onClick={() => update(d => { d.rombels = d.rombels.filter(x => x.id !== r.id); })}>×</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <button className="sm" style={{ marginTop: 8 }} onClick={() => update(d => { d.rombels.push({ id: uid(), label: 'BARU', jenjang: 'SMP', tingkat: 'VII', order: d.rombels.length }); })}>+ Rombel</button>
      </div>
    </>
  );
}
