import { useEffect, useMemo, useRef, useState } from 'react';
import { useMasters, useSemester, useStore } from '../store';
import { Day, DAYS, ScheduleCell, Slot } from '../types';
import { materializeWeek, weeklyLessonSlots } from '../lib/template';
import { applyVariantTags, scheduledTallies, subjectById, teacherById, teacherClashes } from '../lib/curriculum';
import { preflight, validate } from '../lib/scheduleChecks';
import { SolverInput, SolverResult } from '../lib/solver';

export default function Scheduler() {
  const { data, updateSemester } = useStore();
  const sem = useSemester();
  const m = useMasters();
  const [busy, setBusy] = useState(false);
  const [lastRun, setLastRun] = useState<string>('');
  const [lastUnplaced, setLastUnplaced] = useState<SolverResult['unplaced']>([]);
  const [menu, setMenu] = useState<{ rmb: string; day: Day; slotIdx: number; x: number; y: number } | null>(null);

  useEffect(() => {
    if (!menu) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(null); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [menu]);
  const dragRef = useRef<ScheduleCell | null>(null);
  const workerRef = useRef<Worker | null>(null);

  const week = useMemo(() => (sem ? materializeWeek(sem.time) : null), [sem?.time]);
  if (!data || !m || !sem || !week) return <p>Pilih semester dulu.</p>;

  const rombels = [...m.rombels].sort((a, b) => a.order - b.order);
  const tallies = scheduledTallies(sem.schedule);
  const clashes = teacherClashes(sem.schedule, m.teachers, m.subjects);
  const preIssues = preflight(sem, m.subjects, m.teachers, rombels);
  const issues = [...validate(sem, m.subjects, m.teachers, rombels), ...preIssues];
  const weekly = weeklyLessonSlots(sem.time);
  const lockedCount = sem.schedule.filter(c => c.locked).length;
  // non-extra curriculum rows with no assignment yet
  const unstaffed = m.subjects.filter(s => s.category !== 'extra')
    .reduce((n, s) => n + rombels.filter(r =>
      (sem.curriculum[s.id]?.[r.id] ?? 0) > 0 &&
      !sem.assignments.some(a => a.subjectId === s.id && a.rombelId === r.id)).length, 0);

  const cellAt = (rmb: string, day: Day, slotIdx: number) =>
    sem.schedule.find(c => c.rombelId === rmb && c.day === day && c.slotIdx === slotIdx);

  const clashKeys = new Set(clashes.map(c => `${c.day}|${c.slotIdx}|${c.teacherId}`));

  const putCell = (rmb: string, day: Day, slotIdx: number, subjectId: string | null, block = false) =>
    updateSemester(s => {
      s.schedule = s.schedule.filter(c => !(c.rombelId === rmb && c.day === day && c.slotIdx === slotIdx));
      if (subjectId) {
        const a = s.assignments.find(x => x.rombelId === rmb && x.subjectId === subjectId);
        if (a) {
          const slots = [slotIdx];
          if (block) {
            // extend contiguous lesson slots within the day
            const daySlots = week[day];
            const want = (m.subjects.find(x => x.id === subjectId)?.preferredBlock ?? 2);
            for (let i = slotIdx + 1; slots.length < Math.min(want, a.jp); i++)
              if (daySlots[i]?.schedulable) slots.push(i); else break;
          }
          for (const si of slots) {
            s.schedule = s.schedule.filter(c => !(c.rombelId === rmb && c.day === day && c.slotIdx === si));
            s.schedule.push({ rombelId: rmb, day, slotIdx: si, subjectId, teacherId: a.teacherId });
          }
        }
      }
      applyVariantTags(s);
    });

  const moveCell = (src: ScheduleCell, day: Day, slotIdx: number) =>
    updateSemester(s => {
      // move contiguous same-subject run to start at target
      const run = s.schedule
        .filter(c => c.rombelId === src.rombelId && c.subjectId === src.subjectId && c.day === src.day)
        .sort((a, b) => a.slotIdx - b.slotIdx);
      const i0 = run.findIndex(c => c.slotIdx === src.slotIdx);
      const block: ScheduleCell[] = [src];
      for (let i = i0 - 1; i >= 0 && run[i].slotIdx === run[i + 1].slotIdx - 1; i--) block.unshift(run[i]);
      for (let i = i0 + 1; i < run.length && run[i].slotIdx === run[i - 1].slotIdx + 1; i++) block.push(run[i]);
      const len = block.length;
      const targets = Array.from({ length: len }, (_, k) => slotIdx + k);
      if (targets.some(t => !week[day][t]?.schedulable)) return;
      // require free (or own) targets
      if (targets.some(t => { const ex = s.schedule.find(c => c.rombelId === src.rombelId && c.day === day && c.slotIdx === t); return ex && !block.includes(ex); })) return;
      s.schedule = s.schedule.filter(c => !block.includes(c));
      targets.forEach((t, k) =>
        s.schedule.push({ ...block[k], day, slotIdx: t, locked: block[k].locked }));
    });

  const toggleLock = (c: ScheduleCell) =>
    updateSemester(s => {
      const x = s.schedule.find(y => y === c || (y.rombelId === c.rombelId && y.day === c.day && y.slotIdx === c.slotIdx && y.subjectId === c.subjectId));
      if (x) x.locked = !x.locked;
    });

  const resync = () => {
    let updated = 0, dropped = 0;
    updateSemester(s => {
      s.schedule = s.schedule.flatMap(c => {
        const a = s.assignments.find(x => x.rombelId === c.rombelId && x.subjectId === c.subjectId);
        if (!a) { dropped++; return []; }
        if (a.teacherId && c.teacherId !== a.teacherId) { updated++; return [{ ...c, teacherId: a.teacherId }]; }
        return [c];
      });
      applyVariantTags(s);
    });
    setLastRun(`Resync pengampu: ${updated} sel disesuaikan, ${dropped} sel dihapus`);
  };

  const generate = () => {
    const errs = preIssues.filter(i => i.level === 'error');
    if (errs.length) {
      setLastRun(`⛔ ${errs.length} isu preflight — perbaiki dulu (lihat panel Kuota & validasi)`);
      return;
    }
    if (preIssues.length &&
      !confirm(`${preIssues.length} peringatan preflight:\n\n${preIssues.slice(0, 10).map(i => `• ${i.msg}`).join('\n')}${preIssues.length > 10 ? `\n• … ${preIssues.length - 10} lagi` : ''}\n\nLanjut Generate?`))
      return;
    setBusy(true); setLastRun(''); setLastUnplaced([]);
    const input: SolverInput = {
      assignments: sem.assignments.filter(a => a.jp > 0 && a.teacherId),
      rombelIds: rombels.map(r => r.id),
      subjects: m.subjects.map(s => ({
        id: s.id, preferredBlock: s.preferredBlock, jointOk: s.jointOk,
        jointPairs: s.jointPairs, splittable: s.splittable, minBlock: s.minBlock,
        allowedDays: s.allowedDays, allowedJams: s.allowedJams,
      })),
      teachers: m.teachers.map(t => ({ id: t.id, type: t.type })),
      time: sem.time,
      locked: sem.schedule.filter(c => c.locked),
    };
    const w = new Worker(new URL('../lib/solver.worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = w;
    w.onmessage = (e: MessageEvent<SolverResult & { __error?: string; __stack?: string }>) => {
      const r = e.data;
      if (r.__error) {
        console.error('Solver failed:', r.__stack || r.__error);
        setLastRun(`Error: ${r.__error}`);
        setBusy(false); w.terminate(); return;
      }
      updateSemester(s => { s.schedule = r.cells; applyVariantTags(s); });
      setLastRun(`Selesai: ${r.cells.length} sel, ${r.unplaced.length} blok tak terpasang, ${r.clashes.length} bentrok`);
      setLastUnplaced(r.unplaced);
      setBusy(false); w.terminate();
    };
    w.onerror = err => { setLastRun(`Error: ${err.message}`); setBusy(false); w.terminate(); };
    w.postMessage({ input, seeds: 80, repairRounds: 600 });
  };

  // remaining quota for a rombel
  const quota = (rmb: string) =>
    sem.assignments.filter(a => a.rombelId === rmb).map(a => {
      const got = tallies.get(`${rmb}|${a.subjectId}`) ?? 0;
      return { a, got, left: a.jp - got };
    });

  const menuQuota = menu ? quota(menu.rmb) : [];

  // Aggregate unplaced blocks per (rombel, subject) for the breakdown panel
  const unplacedAgg = (() => {
    const m2 = new Map<string, number>();
    for (const u of lastUnplaced) {
      const k = `${u.rombelId}|${u.subjectId}`;
      m2.set(k, (m2.get(k) ?? 0) + u.jp);
    }
    return [...m2.entries()].map(([k, jp]) => {
      const [rombelId, subjectId] = k.split('|');
      return { rombelId, subjectId, jp };
    });
  })();

  /** Advisory hint for why a block couldn't be seated (not solver-exact). */
  const unplacedHint = (u: { rombelId: string; subjectId: string; jp: number }): string => {
    const subj = m.subjects.find(s => s.id === u.subjectId);
    const used = sem.schedule.filter(c => c.rombelId === u.rombelId).length;
    if (weekly - used < u.jp) return 'slot rombel habis';
    const a = sem.assignments.find(x => x.rombelId === u.rombelId && x.subjectId === u.subjectId);
    if (subj && (subj.allowedDays?.length || subj.allowedJams?.length)) {
      const dayOk = (d: Day) => !subj.allowedDays?.length || subj.allowedDays.includes(d);
      const slotOk = (s: Slot) => s.schedulable && (!subj.allowedJams?.length || subj.allowedJams.includes(s.jam ?? -1));
      // per-rombel capacity inside the window
      const cap = DAYS.reduce((n, d) => dayOk(d) ? n + week[d].filter(slotOk).length : n, 0);
      if (a && cap < a.jp) return 'window hari/jam';
      // teacher capacity inside the same window (shared across rombels)
      if (a?.teacherId) {
        const tid = a.teacherId;
        const teacherCap = DAYS.reduce((n, d) => dayOk(d)
          ? n + week[d].map((s, i) => ({ s, i }))
              .filter(x => slotOk(x.s) && !sem.schedule.some(c => c.teacherId === tid && c.day === d && c.slotIdx === x.i))
              .length
          : n, 0);
        const demand = rombels.reduce((n, r) => {
          const ra = sem.assignments.find(x => x.rombelId === r.id && x.subjectId === u.subjectId);
          if (ra?.teacherId !== tid) return n;
          return n
            + sem.schedule.filter(c => c.rombelId === r.id && c.subjectId === u.subjectId).length
            + lastUnplaced.filter(x => x.rombelId === r.id && x.subjectId === u.subjectId).reduce((s, x) => s + x.jp, 0);
        }, 0);
        if (demand > teacherCap) return 'window hari/jam — guru penuh';
      }
      return 'window hari/jam';
    }
    return 'tak muat — coba Lepas kunci';
  };

  return (
    <>
      <div className="row toolbar">
        <h2 style={{ marginRight: 'auto' }}>Scheduler — {sem.label}</h2>
        <span className="mut">{weekly} slot/minggu</span>
        {lockedCount > 0 && <span className="mut" title="Sel terkunci dipertahankan apa adanya — tidak dicek window/minBlock">{lockedCount} terkunci</span>}
        <button className="primary" disabled={busy || !sem.assignments.length}
          title={!sem.assignments.length ? 'Belum ada assignment — isi Pengampu/Formasi dulu' : ''}
          onClick={generate}>{busy ? 'Menyusun…' : '⚡ Generate'}</button>
        <button onClick={() => updateSemester(s => { s.schedule.forEach(c => { c.locked = true; }); })}>🔒 Semua</button>
        <button onClick={() => updateSemester(s => { s.schedule.forEach(c => { c.locked = false; }); })}>Lepas kunci</button>
        <button onClick={resync}>Samakan dgn pengampu</button>
        <button onClick={() => updateSemester(s => { s.schedule = s.schedule.filter(c => c.locked); })}>Kosongkan (sisakan terkunci)</button>
        <button onClick={() => updateSemester(s => { s.schedule = []; })}>Reset total</button>
        {lastRun && <span className="tag">{lastRun}</span>}
      </div>

      {unstaffed > 0 && (
        <p className="need" style={{ display: 'inline-block', margin: '4px 0' }}>
          ⚠ {unstaffed} mapel belum ada guru — lengkapi di Pengampu / Formasi
        </p>
      )}

      {unplacedAgg.length > 0 && (
        <div className="card" style={{ marginBottom: 8 }}>
          <b>Blok tak terpasang ({unplacedAgg.length} mapel·rombel)</b>
          <span className="mut" style={{ fontSize: 11 }}> — petunjuk bersifat indikatif</span>
          <div className="row" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 14, marginTop: 6 }}>
            {rombels.map(r => {
              const items = unplacedAgg.filter(u => u.rombelId === r.id);
              if (!items.length) return null;
              return (
                <div key={r.id} className="quota">
                  <b>{r.label}</b>
                  {items.map(u => (
                    <div key={u.subjectId} className="warn" style={{ fontSize: 11 }}>
                      {subjectById(m.subjects, u.subjectId)?.code ?? u.subjectId} ×{u.jp}JP — {unplacedHint(u)}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="card sched-wrap">
        <table className="grid sched">
          <thead>
            <tr><th>Hari</th><th>Jam</th><th>Pukul</th>{rombels.map(r => <th key={r.id}>{r.label}</th>)}</tr>
          </thead>
          <tbody>
            {DAYS.map(day =>
              week[day].map((slot, si) => (
                <tr key={`${day}-${si}`}>
                  {si === 0 && <th rowSpan={week[day].length} className="daycol">{day === 'JUMAT' ? "JUM'AT" : day}</th>}
                  <td className="num">{slot.jam ?? '–'}</td>
                  <td className="mut">{slot.start}–{slot.end}</td>
                  {rombels.map(r => {
                    if (slot.kind === 'break')
                      return si === 0 || true ? (
                        <td key={r.id} className="fixed" style={{ fontSize: 9 }}>{si === week[day].length - 1 && slot.label ? slot.label : slot.label ?? ''}</td>
                      ) : null;
                    if (slot.kind === 'tahfizh')
                      return <td key={r.id} className="fixed">{si === 0 ? '' : ''}TAHFIZH</td>;
                    const c = cellAt(r.id, day, si);
                    const clashing = c && clashKeys.has(`${day}|${si}|${c.teacherId}`);
                    return (
                      <td key={r.id}
                        className={`cell ${clashing ? 'clash' : ''}`}
                        draggable={!!c}
                        onDragStart={() => { dragRef.current = c ?? null; }}
                        onDragOver={e => e.preventDefault()}
                        onDrop={e => { e.preventDefault(); if (dragRef.current) moveCell(dragRef.current, day, si); }}
                        onClick={e => { e.stopPropagation(); setMenu({ rmb: r.id, day, slotIdx: si, x: e.clientX, y: e.clientY }); }}
                      >
                        {c ? (
                          <>
                            <div className="subj">{subjectById(m.subjects, c.variantId ?? c.subjectId)?.aliases[0] ?? subjectById(m.subjects, c.variantId ?? c.subjectId)?.name}</div>
                            <div className="tch">{teacherById(m.teachers, c.teacherId)?.name} {c.locked ? '🔒' : ''}</div>
                          </>
                        ) : <span className="mut">·</span>}
                      </td>
                    );
                  })}
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>

      {menu && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 40 }} onClick={() => setMenu(null)} />
          <div className="card" style={{
            position: 'fixed', zIndex: 50, width: 370, maxHeight: '70vh', overflowY: 'auto',
            left: Math.max(8, Math.min(menu.x, window.innerWidth - 390)),
            top: Math.max(8, Math.min(menu.y, window.innerHeight - 420)),
            border: '2px solid var(--green-2)', boxShadow: '0 8px 28px rgba(0,0,0,.25)',
          }}>
          <div className="row">
            <b>{rombels.find(r => r.id === menu.rmb)?.label} — {menu.day} slot {menu.slotIdx}</b>
            <button className="sm" onClick={() => setMenu(null)}>tutup</button>
            {cellAt(menu.rmb, menu.day, menu.slotIdx) && (
              <>
                <button className="sm" onClick={() => { toggleLock(cellAt(menu.rmb, menu.day, menu.slotIdx)!); setMenu(null); }}>Kunci/lepas</button>
                <button className="sm danger" onClick={() => { putCell(menu.rmb, menu.day, menu.slotIdx, null); setMenu(null); }}>Hapus</button>
              </>
            )}
          </div>
          <table className="grid" style={{ marginTop: 8 }}>
            <thead><tr><th>Mapel</th><th>Guru</th><th className="num">Sisa</th><th></th></tr></thead>
            <tbody>
              {menuQuota.map(({ a, left }) => (
                <tr key={a.subjectId} className={left <= 0 ? 'zero' : ''}>
                  <td>{subjectById(m.subjects, a.subjectId)?.name}</td>
                  <td>{teacherById(m.teachers, a.teacherId)?.name}</td>
                  <td className={`num ${left < 0 ? 'bad' : left === 0 ? 'ok' : ''}`}>{left}</td>
                  <td>
                    <button className="sm" disabled={left <= 0} onClick={() => { putCell(menu.rmb, menu.day, menu.slotIdx, a.subjectId); setMenu(null); }}>1 slot</button>{' '}
                    <button className="sm" disabled={left <= 0} onClick={() => { putCell(menu.rmb, menu.day, menu.slotIdx, a.subjectId, true); setMenu(null); }}>blok</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </>
      )}

      <div className="card">
        <h3>Kuota & validasi</h3>
        <div className="row" style={{ alignItems: 'flex-start' }}>
          {rombels.map(r => {
            const q = quota(r.id);
            const bad = q.filter(x => x.left !== 0);
            return (
              <div key={r.id} className="quota" style={{ minWidth: 120 }}>
                <b>{r.label}</b>
                {bad.length === 0 ? <div className="full">✓ lengkap</div> :
                  bad.map(x => (
                    <div key={x.a.subjectId} className={x.left < 0 ? 'over' : ''}>
                      {subjectById(m.subjects, x.a.subjectId)?.code} {x.got}/{x.a.jp}
                    </div>
                  ))}
              </div>
            );
          })}
        </div>
        <ul className="issues">
          {issues.slice(0, 40).map((i, k) => <li key={k} className={i.level === 'error' ? 'error' : 'warn'}>{i.msg}</li>)}
          {issues.length > 40 && <li>… {issues.length - 40} lagi</li>}
        </ul>
      </div>
    </>
  );
}
