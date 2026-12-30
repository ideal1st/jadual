import { useRef } from 'react';
import { useSemester, useStore } from '../store';
import { DAYS, Day, TimeConfig } from '../types';
import { materializeWeek, weeklyLessonSlots } from '../lib/template';

export default function Settings() {
  const { data, update, updateSemester, exportJSON, importJSON, resetAll } = useStore();
  const sem = useSemester();
  const jsonRef = useRef<HTMLInputElement>(null);
  if (!data) return null;

  const tc = sem?.time;
  const setTC = (fn: (t: TimeConfig) => void) => updateSemester(s => fn(s.time));
  const tcWeek = tc ? materializeWeek(tc) : null;
  // schedule cells sitting on slots that no longer exist under this TimeConfig
  const orphans = sem && tcWeek
    ? sem.schedule.filter(c => !tcWeek[c.day]?.[c.slotIdx]?.schedulable).length
    : 0;

  return (
    <>
      <h2>Pengaturan</h2>

      <div className="card">
        <h3>Branding & Tanda Tangan</h3>
        <div className="row">
          <label className="f">Lembaga SMP<input value={data.branding.lembagaSMP} onChange={e => update(d => { d.branding.lembagaSMP = e.target.value; })} /></label>
          <label className="f">Lembaga TDP<input value={data.branding.lembagaTDP} onChange={e => update(d => { d.branding.lembagaTDP = e.target.value; })} /></label>
          <label className="f">Pesantren<input value={data.branding.pesantren} onChange={e => update(d => { d.branding.pesantren = e.target.value; })} /></label>
          <label className="f">Kota<input value={data.branding.kota} onChange={e => update(d => { d.branding.kota = e.target.value; })} /></label>
          <label className="f">Kepala SMP<input value={data.branding.kepsekSMP} onChange={e => update(d => { d.branding.kepsekSMP = e.target.value; })} /></label>
          <label className="f">Kepala TDP<input value={data.branding.kepsekTDP} onChange={e => update(d => { d.branding.kepsekTDP = e.target.value; })} /></label>
        </div>
      </div>

      {data.semesters.some(s => s.snapshot) && (
        <div className="card">
          <h3>Semester dengan master beku</h3>
          <p className="mut">
            Perubahan branding/master di halaman ini tidak memengaruhi semester beku:{' '}
            {data.semesters.filter(s => s.snapshot).map(s => s.label).join(', ')}.
          </p>
        </div>
      )}

      {sem && tc && (
        <div className="card">
          <h3>Struktur Hari & Jam — {sem.label}</h3>
          <p className="mut">Panjang JP berlaku untuk semua mapel dan diatur per semester. Slot pelajaran: default global + override per hari.</p>
          <div className="row">
            <label className="f">Mulai hari<input value={tc.dayStart} onChange={e => setTC(t => { t.dayStart = e.target.value; })} style={{ width: 70 }} /></label>
            <label className="f">Panjang JP (menit)<input type="number" value={tc.jpMinutes} onChange={e => setTC(t => { t.jpMinutes = +e.target.value || 35; })} style={{ width: 70 }} /></label>
            <label className="f">Slot pelajaran default<input type="number" value={tc.lessonSlots} onChange={e => setTC(t => { t.lessonSlots = +e.target.value || 6; })} style={{ width: 60 }} /></label>
            <label className="f">Slot Tahfizh<input type="number" value={tc.tahfizhSlots} onChange={e => setTC(t => { t.tahfizhSlots = +e.target.value || 0; })} style={{ width: 60 }} /></label>
            <label className="f">Menit Tahfizh<input type="number" value={tc.tahfizhMinutes} onChange={e => setTC(t => { t.tahfizhMinutes = +e.target.value || 30; })} style={{ width: 60 }} /></label>
            <label className="f">Tahfizh setelah pelajaran ke-<input type="number" value={tc.tahfizhAfterLesson} onChange={e => setTC(t => { t.tahfizhAfterLesson = +e.target.value || 0; })} style={{ width: 60 }} /></label>
          </div>
          <div className="row" style={{ marginTop: 10 }}>
            <span className="mut">Jelajah:</span>
            <label className="f">Setelah pelajaran ke-<input type="number" value={tc.breaks[0]?.afterLesson ?? 2} onChange={e => setTC(t => { t.breaks[0].afterLesson = +e.target.value || 0; })} style={{ width: 60 }} /></label>
            <label className="f">Durasi (menit)<input type="number" value={tc.breaks[0]?.minutes ?? 25} onChange={e => setTC(t => { t.breaks[0].minutes = +e.target.value || 25; })} style={{ width: 60 }} /></label>
            <label className="f">Label<input value={tc.breaks[0]?.label ?? 'JELAJAH'} onChange={e => setTC(t => { t.breaks[0].label = e.target.value; })} style={{ width: 100 }} /></label>
          </div>
          <h3>Override per hari</h3>
          <table className="grid" style={{ maxWidth: 640 }}>
            <thead><tr><th>Hari</th><th className="num">Slot pelajaran</th><th className="num">Slot Tahfizh</th><th>Label akhir</th><th>Pratinjau</th></tr></thead>
            <tbody>
              {DAYS.map(d => {
                const o = tc.dayOverrides[d] ?? {};
                const wk = materializeWeek(tc)[d];
                const eff = o.lessonSlots ?? tc.lessonSlots;
                return (
                  <tr key={d}>
                    <td>{d === 'JUMAT' ? "JUM'AT" : d}</td>
                    <td className="num">
                      <input type="number" style={{ width: 50 }} value={o.lessonSlots ?? ''} placeholder={String(tc.lessonSlots)}
                        onChange={e => setTC(t => {
                          const v = e.target.value === '' ? undefined : +e.target.value;
                          t.dayOverrides[d] = { ...t.dayOverrides[d], lessonSlots: v };
                        })} />
                      <span className="mut"> ({eff})</span>
                    </td>
                    <td className="num">
                      <input type="number" style={{ width: 50 }} value={o.tahfizhSlots ?? ''} placeholder={String(tc.tahfizhSlots)}
                        onChange={e => setTC(t => {
                          const v = e.target.value === '' ? undefined : +e.target.value;
                          t.dayOverrides[d] = { ...t.dayOverrides[d], tahfizhSlots: v };
                        })} />
                    </td>
                    <td>
                      <input style={{ width: 90 }} value={o.endLabel ?? ''} placeholder="—"
                        onChange={e => setTC(t => {
                          t.dayOverrides[d] = { ...t.dayOverrides[d], endLabel: e.target.value || undefined };
                        })} />
                    </td>
                    <td className="mut" style={{ fontSize: 10 }}>{wk.filter(s => s.kind !== 'break').map(s => `${s.jam}:${s.start}-${s.end}${s.kind === 'tahfizh' ? 'T' : ''}`).join(' · ')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mut">Total slot pelajaran/minggu: <b>{weeklyLessonSlots(tc)}</b></p>
          <div className="row">
            <button className="sm" onClick={() => {
              if (confirm(`Terapkan struktur jam "${sem.label}" ke SEMUA semester?`))
                update(d => { for (const s of d.semesters) s.time = structuredClone(tc); });
            }}>Terapkan ke semua semester</button>
            {orphans > 0 && (
              <button className="sm danger" onClick={() => {
                if (confirm(`Hapus ${orphans} sel terjadwal yang berada di luar slot pelajaran?`))
                  updateSemester(s => { s.schedule = s.schedule.filter(c => tcWeek![c.day]?.[c.slotIdx]?.schedulable); });
              }}>Pangkas {orphans} sel di luar rentang</button>
            )}
          </div>
        </div>
      )}

      <div className="card">
        <h3>Backup / Restore / Reset</h3>
        <div className="row">
          <button onClick={() => {
            const blob = new Blob([exportJSON()], { type: 'application/json' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `ks-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click();
          }}>⬇ Export JSON</button>
          <button onClick={() => jsonRef.current?.click()}>⬆ Import JSON</button>
          <input ref={jsonRef} type="file" accept=".json" hidden
            onChange={async e => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              if (!confirm('Import akan MENIMPA seluruh data saat ini. Lanjutkan?')) return;
              const err = importJSON(await f.text()); if (err) alert(err);
            }} />
          <button className="danger" onClick={() => { if (confirm('Reset semua data ke contoh awal?')) resetAll(); }}>Reset ke seed</button>
        </div>
      </div>
    </>
  );
}
