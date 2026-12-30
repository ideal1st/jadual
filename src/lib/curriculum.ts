import { Assignment, ID, Rombel, ScheduleCell, Semester, Subject, Teacher } from '../types';

export const subjectById = (subjects: Subject[], id: ID) => subjects.find(s => s.id === id);
export const teacherById = (teachers: Teacher[], id: ID) => teachers.find(t => t.id === id);
export const rombelById = (rombels: Rombel[], id: ID) => rombels.find(r => r.id === id);

/** JP a subject should have for a rombel, from the curriculum matrix (0 = not taught). */
export function curriculumJP(sem: Semester, subjectId: ID, rombelId: ID): number {
  return sem.curriculum[subjectId]?.[rombelId] ?? 0;
}

/** Total curriculum JP per rombel (excluding extras). */
export function rombelCurriculumTotal(sem: Semester, subjects: Subject[], rombelId: ID): number {
  return subjects
    .filter(s => s.category !== 'extra')
    .reduce((n, s) => n + curriculumJP(sem, s.id, rombelId), 0);
}

/** Category percentage breakdown for a rombel (as in Struktur SMP sheet). */
export function categoryBreakdown(sem: Semester, subjects: Subject[], rombelId: ID) {
  const sum: Record<string, number> = { 'syari-arab': 0, tahfidz: 0, umum: 0 };
  for (const s of subjects) {
    const jp = curriculumJP(sem, s.id, rombelId);
    if (s.category in sum) sum[s.category] += jp;
  }
  const total = sum['syari-arab'] + sum.tahfidz + sum.umum || 1;
  return {
    'syari-arab': (sum['syari-arab'] / total) * 100,
    tahfidz: (sum.tahfidz / total) * 100,
    umum: (sum.umum / total) * 100,
  };
}

/** Reconcile non-extra assignments to the curriculum matrix: assignments whose
 *  curriculum JP became 0 are dropped (with their schedule cells); JP mismatches
 *  are resynced. Extras (no curriculum row) are never touched. */
export function reconcileAssignments(
  sem: Semester,
  subjects: Subject[],
  scope?: { subjectId: ID; rombelId: ID },
): { removed: number; resynced: number } {
  const nonExtra = new Set(subjects.filter(s => s.category !== 'extra').map(s => s.id));
  let removed = 0, resynced = 0;
  sem.assignments = sem.assignments.filter(a => {
    if (!nonExtra.has(a.subjectId)) return true;
    if (scope && (a.subjectId !== scope.subjectId || a.rombelId !== scope.rombelId)) return true;
    const cp = sem.curriculum[a.subjectId]?.[a.rombelId] ?? 0;
    if (cp === 0) {
      removed++;
      sem.schedule = sem.schedule.filter(c => !(c.rombelId === a.rombelId && c.subjectId === a.subjectId));
      return false;
    }
    if (a.jp !== cp) { a.jp = cp; resynced++; }
    return true;
  });
  return { removed, resynced };
}

/** Enforce declared variant counts on scheduled cells: keeps existing valid
 *  tags (up to each declared n), drops undeclared/excess tags, tags the rest.
 *  Variant cells still count under the parent subject for quotas/clashes. */
export function applyVariantTags(sem: Semester): void {
  for (const a of sem.assignments) {
    const cells = sem.schedule.filter(c => c.rombelId === a.rombelId && c.subjectId === a.subjectId);
    const declared = new Map((a.variants ?? []).map(v => [v.subjectId, v.n]));
    const used = new Map<ID, number>();
    for (const c of cells) {
      if (!c.variantId) continue;
      const n = used.get(c.variantId) ?? 0;
      if (n < (declared.get(c.variantId) ?? 0)) used.set(c.variantId, n + 1);
      else delete c.variantId;
    }
    for (const [vid, n] of declared) {
      let need = n - (used.get(vid) ?? 0);
      for (const c of cells) {
        if (need <= 0) break;
        if (!c.variantId) { c.variantId = vid; need--; }
      }
    }
  }
}

/** Beban Guru: jp per (subjectId, teacherId). */
export function bebanGuru(assignments: Assignment[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const a of assignments) {
    if (!a.teacherId) continue;
    const k = `${a.subjectId}|${a.teacherId}`;
    m.set(k, (m.get(k) ?? 0) + a.jp);
  }
  return m;
}

/** Distribusi Beban: per (subjectId, teacherId) -> ordered rombel list. */
export function distribusi(assignments: Assignment[], rombels: Rombel[]): Map<string, Rombel[]> {
  const m = new Map<string, Rombel[]>();
  const order = [...rombels].sort((a, b) => a.order - b.order);
  for (const r of order)
    for (const a of assignments.filter(x => x.rombelId === r.id && x.teacherId)) {
      const k = `${a.subjectId}|${a.teacherId}`;
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(r);
    }
  return m;
}

export const distKey = (subjectId: ID, teacherId: ID) => `${subjectId}|${teacherId}`;

/** Guru Mapel row per teacher: list of {subject, rombels, jp} + JJM + Bobot. */
export interface GuruMapelRow {
  subjectId: ID;
  rombels: Rombel[];
  jp: number;
}
export interface GuruMapel {
  teacherId: ID;
  rows: GuruMapelRow[];
  jjm: number;
  waliKelasOf?: ID;
  tahfizh?: string;
  lughoh?: string;
  bobot: number;
}
export function guruMapel(sem: Semester, teachers: Teacher[], rombels: Rombel[]): GuruMapel[] {
  const order = [...rombels].sort((a, b) => a.order - b.order);
  return teachers.map(t => {
    const rows: GuruMapelRow[] = [];
    const bySubject = new Map<ID, Rombel[]>();
    for (const a of sem.assignments)
      if (a.teacherId === t.id) {
        const r = rombelById(order, a.rombelId);
        if (r) {
          if (!bySubject.has(a.subjectId)) bySubject.set(a.subjectId, []);
          bySubject.get(a.subjectId)!.push(r);
        }
      }
    for (const [subjectId, rs] of bySubject)
      rows.push({ subjectId, rombels: rs, jp: rs.length ? sem.assignments.find(a => a.subjectId === subjectId && a.teacherId === t.id && a.rombelId === rs[0].id)!.jp * rs.length : 0 });
    const jjm = sem.assignments.filter(a => a.teacherId === t.id).reduce((n, a) => n + a.jp, 0);
    const duties = [t.duties.tahfizh, t.duties.lughoh].filter(Boolean).length;
    const bobot = 40 + (t.waliKelasOf ? 2 : 0) + duties * 5;
    return { teacherId: t.id, rows, jjm, waliKelasOf: t.waliKelasOf, tahfizh: t.duties.tahfizh, lughoh: t.duties.lughoh, bobot };
  });
}

/** Scheduled count per (rombel, subject). */
export function scheduledTallies(cells: ScheduleCell[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const c of cells) {
    const k = `${c.rombelId}|${c.subjectId}`;
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

/** Teacher clash list: cells where a non-team teacher occupies 2+ classes at once.
 *  Same-subject overlap is legal for subjects flagged jointOk (combined session). */
export function teacherClashes(cells: ScheduleCell[], teachers: Teacher[], subjects: Subject[] = []) {
  const teamIds = new Set(teachers.filter(t => t.type === 'team').map(t => t.id));
  const jointOk = new Set(subjects.filter(s => s.jointOk).map(s => s.id));
  const bySlotTeacher = new Map<string, ScheduleCell[]>();
  for (const c of cells) {
    if (!c.teacherId || teamIds.has(c.teacherId)) continue;
    const k = `${c.day}|${c.slotIdx}|${c.teacherId}`;
    if (!bySlotTeacher.has(k)) bySlotTeacher.set(k, []);
    bySlotTeacher.get(k)!.push(c);
  }
  const clashes: { day: string; slotIdx: number; teacherId: ID; cells: ScheduleCell[] }[] = [];
  for (const [k, cs] of bySlotTeacher)
    if (cs.length > 1) {
      const sameJoint = cs.every(c => c.subjectId === cs[0].subjectId) && jointOk.has(cs[0].subjectId);
      if (sameJoint) continue;
      const [day, slotIdx, teacherId] = k.split('|');
      clashes.push({ day, slotIdx: +slotIdx, teacherId, cells: cs });
    }
  return clashes;
}
