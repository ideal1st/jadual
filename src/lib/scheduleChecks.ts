import { Assignment, DAYS, Rombel, ScheduleCell, Semester, Subject, Teacher } from '../types';
import { materializeWeek, weeklyLessonSlots } from './template';
import { scheduledTallies, teacherClashes } from './curriculum';

export interface Issue {
  level: 'error' | 'warn';
  msg: string;
}

/** Full validation of a semester's assignments + schedule against template & quotas. */
export function validate(sem: Semester, subjects: Subject[], teachers: Teacher[], rombels: Rombel[]): Issue[] {
  const issues: Issue[] = [];
  const subName = (id: string) => subjects.find(s => s.id === id)?.name ?? id;
  const rName = (id: string) => rombels.find(r => r.id === id)?.label ?? id;

  // Slot budget: Σ assignments.jp per rombel ≤ weekly schedulable
  const weekly = weeklyLessonSlots(sem.time);
  for (const r of rombels) {
    const total = sem.assignments.filter(a => a.rombelId === r.id).reduce((n, a) => n + a.jp, 0);
    if (total > weekly)
      issues.push({ level: 'error', msg: `${r.label}: ${total} JP assigned but only ${weekly} lesson slots/week` });
  }

  // Scheduled tally vs assignment JP
  const tallies = scheduledTallies(sem.schedule);
  for (const a of sem.assignments) {
    const got = tallies.get(`${a.rombelId}|${a.subjectId}`) ?? 0;
    if (got !== a.jp)
      issues.push({ level: 'warn', msg: `${rName(a.rombelId)} ${subName(a.subjectId)}: ${got}/${a.jp} JP scheduled` });
  }
  // Assignment↔curriculum drift for non-extra subjects (reconcile should prevent this — safety net)
  const nonExtra = new Set(subjects.filter(s => s.category !== 'extra').map(s => s.id));
  const activeTch = new Set(teachers.filter(t => t.active).map(t => t.id));
  for (const a of sem.assignments) {
    if (nonExtra.has(a.subjectId)) {
      const cp = sem.curriculum[a.subjectId]?.[a.rombelId] ?? 0;
      if (cp === 0) issues.push({ level: 'warn', msg: `${rName(a.rombelId)} ${subName(a.subjectId)}: ada pengampu tapi JP struktur = 0` });
      else if (cp !== a.jp) issues.push({ level: 'warn', msg: `${rName(a.rombelId)} ${subName(a.subjectId)}: JP ${a.jp} ≠ struktur ${cp}` });
    }
    if (a.teacherId && !activeTch.has(a.teacherId))
      issues.push({ level: 'warn', msg: `${rName(a.rombelId)} ${subName(a.subjectId)}: guru nonaktif/tidak dikenal` });
  }

  // Variant declarations: valid variant subject, sane counts, no stray cell tags
  for (const a of sem.assignments) {
    const vars = a.variants ?? [];
    const total = vars.reduce((n, x) => n + x.n, 0);
    if (total > a.jp)
      issues.push({ level: 'warn', msg: `${rName(a.rombelId)} ${subName(a.subjectId)}: varian total ${total} JP > ${a.jp} JP` });
    for (const v of vars) {
      const vs = subjects.find(x => x.id === v.subjectId);
      if (!vs) issues.push({ level: 'warn', msg: `${rName(a.rombelId)} ${subName(a.subjectId)}: varian tak dikenal ${v.subjectId}` });
      else if (vs.variantOf !== a.subjectId)
        issues.push({ level: 'warn', msg: `${rName(a.rombelId)} ${subName(a.subjectId)}: ${vs.name} bukan varian mapel ini` });
    }
  }
  const declByKey = new Map(sem.assignments.map(a => [`${a.rombelId}|${a.subjectId}`, new Set((a.variants ?? []).map(v => v.subjectId))]));
  for (const c of sem.schedule)
    if (c.variantId && !declByKey.get(`${c.rombelId}|${c.subjectId}`)?.has(c.variantId))
      issues.push({ level: 'warn', msg: `${rName(c.rombelId)} ${subName(c.subjectId)} @${c.day}#${c.slotIdx}: varian ${subName(c.variantId)} tidak dideklarasikan` });

  // Cells with no assignment
  for (const c of sem.schedule)
    if (!sem.assignments.some(a => a.rombelId === c.rombelId && a.subjectId === c.subjectId && a.teacherId === c.teacherId))
      issues.push({ level: 'warn', msg: `${rName(c.rombelId)} ${subName(c.subjectId)} @${c.day}#${c.slotIdx}: no matching assignment` });

  // Teacher clashes
  for (const cl of teacherClashes(sem.schedule, teachers, subjects)) {
    const tName = teachers.find(t => t.id === cl.teacherId)?.name ?? cl.teacherId;
    issues.push({ level: 'error', msg: `${tName} bentrok ${cl.day} slot ${cl.slotIdx} (${cs_names(cl.cells, rombels)})` });
  }

  // Cells on non-schedulable slots (e.g. after shrinking the time structure)
  const week = materializeWeek(sem.time);
  const orphans = sem.schedule.filter(c => !week[c.day]?.[c.slotIdx]?.schedulable).length;
  if (orphans)
    issues.push({ level: 'warn', msg: `${orphans} sel terjadwal di luar slot pelajaran — pangkas di Pengaturan` });

  // Tahfidz slots vs curriculum Tahfidz JP
  const tfSubject = subjects.find(s => s.category === 'tahfidz');
  if (tfSubject)
    for (const r of rombels) {
      const tfJP = sem.curriculum[tfSubject.id]?.[r.id] ?? 0;
      const tfSlots = DAYS.reduce((n, d) => n + week[d].filter(s => s.kind === 'tahfizh').length, 0);
      if (tfSlots > 0 && tfJP !== tfSlots)
        issues.push({ level: 'warn', msg: `Tahfizh: curriculum ${tfJP} JP but template has ${tfSlots} slots/week` });
      break; // same template for all classes; one check is enough
    }

  // Pinned slots must be schedulable
  for (const a of sem.assignments)
    for (const p of a.pinnedSlots ?? [])
      if (!week[p.day]?.[p.slotIdx]?.schedulable)
        issues.push({ level: 'error', msg: `${rName(a.rombelId)} ${subName(a.subjectId)}: pinned slot ${p.day}#${p.slotIdx} is not a lesson slot` });

  // Subject day/jam window violations (scheduled cells outside allowedDays/allowedJams)
  const winOf = new Map(subjects.filter(s => s.allowedDays?.length || s.allowedJams?.length).map(s => [s.id, s]));
  if (winOf.size) {
    for (const c of sem.schedule) {
      const s = winOf.get(c.subjectId);
      if (!s) continue;
      const jam = week[c.day]?.[c.slotIdx]?.jam;
      if ((s.allowedDays?.length && !s.allowedDays.includes(c.day)) ||
          (s.allowedJams?.length && jam !== undefined && !s.allowedJams.includes(jam)))
        issues.push({ level: 'warn', msg: `${rName(c.rombelId)} ${subName(c.subjectId)} @${c.day}#${jam ?? c.slotIdx}: di luar hari/jam yang diizinkan${c.locked ? ' (terkunci)' : ''}` });
    }
  }

  // Unsplittable subject scheduled as multiple separate runs
  for (const a of sem.assignments) {
    const s = subjects.find(x => x.id === a.subjectId);
    if (s?.splittable === false) {
      const days = new Set(sem.schedule.filter(c => c.rombelId === a.rombelId && c.subjectId === a.subjectId).map(c => c.day));
      const perDay = [...days].map(d => sem.schedule.filter(c => c.rombelId === a.rombelId && c.subjectId === a.subjectId && c.day === d).length);
      if (days.size > 1 || perDay.some(n => n !== a.jp))
        issues.push({ level: 'warn', msg: `${rName(a.rombelId)} ${subName(a.subjectId)}: mapel tidak-splittable terjadwal terpisah` });
    }
    // minBlock violations: any same-day contiguous run shorter than minBlock
    const minB = s?.minBlock ?? 1;
    if (minB > 1) {
      for (const d of DAYS) {
        const idxs = sem.schedule.filter(c => c.rombelId === a.rombelId && c.subjectId === a.subjectId && c.day === d).map(c => c.slotIdx).sort((x, y) => x - y);
        const runs: number[][] = [];
        for (const i of idxs) {
          const last = runs[runs.length - 1];
          if (last && last[last.length - 1] === i - 1) last.push(i); else runs.push([i]);
        }
        for (const run of runs)
          if (run.length < minB)
            issues.push({ level: 'warn', msg: `${rName(a.rombelId)} ${subName(a.subjectId)} @${d}: blok ${run.length} < min ${minB}` });
      }
    }
  }

  // Joint-pair alignment: paired subject cell without all partners sharing the slot
  for (const s of subjects)
    for (const group of s.jointPairs ?? []) {
      const seen = new Set<string>();
      for (const c of sem.schedule) {
        if (c.subjectId !== s.id || !group.includes(c.rombelId)) continue;
        const k = `${c.day}|${c.slotIdx}`;
        if (seen.has(k)) continue;
        const present = group.filter(rid => sem.schedule.some(x => x.subjectId === s.id && x.rombelId === rid && x.day === c.day && x.slotIdx === c.slotIdx));
        if (present.length < group.length) {
          seen.add(k);
          issues.push({ level: 'warn', msg: `${subName(s.id)} @${c.day}#${c.slotIdx}: pasangan tidak lengkap (${present.map(rName).join('+')} dari ${group.map(rName).join('+')})` });
        }
      }
    }

  return issues;
}

/** Pre-Generate checks: structural feasibility of the assignment/config before solving. */
export function preflight(sem: Semester, subjects: Subject[], teachers: Teacher[], rombels: Rombel[]): Issue[] {
  const issues: Issue[] = [];
  const subName = (id: string) => subjects.find(s => s.id === id)?.name ?? id;
  const rName = (id: string) => rombels.find(r => r.id === id)?.label ?? id;
  const tName = (id: string) => teachers.find(t => t.id === id)?.name ?? id;
  const weekly = weeklyLessonSlots(sem.time);
  const week = materializeWeek(sem.time);
  const dayLen = new Map(DAYS.map(d => [d, week[d].filter(s => s.schedulable).length]));
  const maxDay = Math.max(...dayLen.values());

  // Quota fit per rombel
  for (const r of rombels) {
    const total = sem.assignments.filter(a => a.rombelId === r.id).reduce((n, a) => n + a.jp, 0);
    if (total > weekly)
      issues.push({ level: 'error', msg: `${r.label}: ${total} JP > ${weekly} slot/minggu` });
  }

  for (const a of sem.assignments) {
    const s = subjects.find(x => x.id === a.subjectId);
    if (!s) continue;
    // Assignments without a teacher are silently skipped by the solver
    if (a.jp > 0 && !a.teacherId)
      issues.push({ level: 'error', msg: `${rName(a.rombelId)} ${subName(a.subjectId)}: JP tanpa guru — dilewati solver` });
    // Unsplittable feasibility
    if (s.splittable === false && a.jp > maxDay)
      issues.push({ level: 'error', msg: `${rName(a.rombelId)} ${subName(a.subjectId)}: ${a.jp} JP tidak-splittable > hari terpanjang (${maxDay} slot)` });
    if (a.jp < (s.minBlock ?? 1))
      issues.push({ level: 'warn', msg: `${rName(a.rombelId)} ${subName(a.subjectId)}: ${a.jp} JP < minBlock ${s.minBlock} — akan jadi satu blok` });
    // Window feasibility: jp must fit inside allowed day/jam slots
    if (s.allowedDays?.length || s.allowedJams?.length) {
      const capacity = DAYS.reduce((n, d) => {
        if (s.allowedDays?.length && !s.allowedDays.includes(d)) return n;
        return n + week[d].filter(sl => sl.schedulable && (!s.allowedJams?.length || s.allowedJams.includes(sl.jam!))).length;
      }, 0);
      if (a.jp > capacity)
        issues.push({ level: 'error', msg: `${rName(a.rombelId)} ${subName(a.subjectId)}: ${a.jp} JP > kapasitas window ${capacity} slot` });
      // Pin inside window?
      for (const p of a.pinnedSlots ?? []) {
        const jam = week[p.day]?.[p.slotIdx]?.jam;
        if ((s.allowedDays?.length && !s.allowedDays.includes(p.day)) ||
            (s.allowedJams?.length && jam !== undefined && !s.allowedJams.includes(jam)))
          issues.push({ level: 'warn', msg: `${rName(a.rombelId)} ${subName(a.subjectId)}: pin @${p.day}#${p.slotIdx} di luar window` });
      }
    }
  }

  // Double pins: same teacher at the same pinned slot twice
  // (legal when it's the same jointOk subject — a combined session)
  const jointOkIds = new Set(subjects.filter(s => s.jointOk).map(s => s.id));
  const pinSeen = new Map<string, { rombelId: string; subjectId: string }>();
  for (const a of sem.assignments)
    for (const p of a.pinnedSlots ?? []) {
      const k = `${a.teacherId}|${p.day}|${p.slotIdx}`;
      const prev = pinSeen.get(k);
      if (prev && !(prev.subjectId === a.subjectId && jointOkIds.has(a.subjectId)))
        issues.push({ level: 'error', msg: `${tName(a.teacherId)} di-pin dua kali @${p.day}#${p.slotIdx} (${rName(prev.rombelId)} ${subName(prev.subjectId)} vs ${rName(a.rombelId)} ${subName(a.subjectId)})` });
      else pinSeen.set(k, { rombelId: a.rombelId, subjectId: a.subjectId });
    }

  // Joint-pair consistency
  for (const s of subjects)
    (s.jointPairs ?? []).forEach((group, gi) => {
      const members = group.map(rid => sem.assignments.find(a => a.subjectId === s.id && a.rombelId === rid));
      const labels = group.map(rName).join('+');
      if (members.some(m => !m)) {
        const variantOnly = group.filter((rid, i) => !members[i] &&
          sem.assignments.some(a => a.rombelId === rid && (a.variants ?? []).some(v => v.subjectId === s.id)));
        const hint = variantOnly.length
          ? ` — ${variantOnly.map(rName).join(', ')} hanya sbg varian; varian tidak dihitung sbg assignment`
          : '';
        issues.push({ level: 'warn', msg: `${subName(s.id)} pasangan ${gi + 1} (${labels}): rombel tanpa assignment${hint}` });
      }
      const real = members.filter((m): m is Assignment => !!m);
      if (new Set(real.map(m => m.teacherId)).size > 1)
        issues.push({ level: 'warn', msg: `${subName(s.id)} pasangan ${gi + 1} (${labels}): guru berbeda — gabungan tidak akan searah` });
      if (new Set(real.map(m => m.jp)).size > 1)
        issues.push({ level: 'warn', msg: `${subName(s.id)} pasangan ${gi + 1} (${labels}): JP tidak sama` });
    });

  return issues;
}

const cs_names = (cells: ScheduleCell[], rombels: Rombel[]) =>
  cells.map(c => rombels.find(r => r.id === c.rombelId)?.label ?? '?').join(' + ');
