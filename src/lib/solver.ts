import { Assignment, Day, DAYS, ScheduleCell, Subject, Teacher, TimeConfig } from '../types';
import { lessonSlotIndexes, materializeDay } from './template';

export interface SolverInput {
  assignments: Assignment[];
  rombelIds: string[];
  subjects: Pick<Subject, 'id' | 'preferredBlock' | 'jointOk' | 'jointPairs' | 'splittable' | 'minBlock' | 'allowedDays' | 'allowedJams'>[];
  teachers: Pick<Teacher, 'id' | 'type'>[];
  time: TimeConfig;
  locked: ScheduleCell[]; // cells to keep fixed
}

export interface SolverResult {
  cells: ScheduleCell[];
  unplaced: { rombelId: string; subjectId: string; jp: number }[];
  clashes: { day: Day; slotIdx: number; teacherId: string; rombelIds: string[] }[];
  score: number;
  attempts: number;
}

interface Block {
  rombelId: string;
  subjectId: string;
  teacherId: string;
  size: number;
  pinned?: { day: Day; slotIdx: number }[];
  key: string; // rombelId|subjectId — same-block-day soft grouping
}

/** A bound placement across a designated joint pair group: one slot placement
 *  emits cells for every rombel in the group. Degrades to single blocks if unseatable. */
interface JointBlock {
  rombelIds: string[];
  subjectId: string;
  teacherId: string;
  size: number;
  groupId: string;
}

/** Split jp into block sizes: chunk by pref; a leftover < min merges into the last block.
 *  splittable=false → a single [jp] block. */
export function splitBlocks(jp: number, pref: number, min = 1, splittable = true): number[] {
  if (!splittable || jp <= pref) return [jp];
  const out: number[] = [];
  let rest = jp;
  while (rest > pref) { out.push(pref); rest -= pref; }
  if (rest < min && out.length > 0) out[out.length - 1] += rest;
  else out.push(rest);
  return out;
}

const tkey = (day: Day, slotIdx: number) => `${day}|${slotIdx}`;

type WinMap = Map<string, { days: Set<Day> | null; jams: Set<number> | null }>;

export function solve(input: SolverInput, seeds = 60, repairRounds = 400): SolverResult {
  const { assignments, rombelIds, subjects, teachers, time, locked } = input;
  const slotIdxs = lessonSlotIndexes(time);
  const jamOf = Object.fromEntries(
    DAYS.map(d => [d, materializeDay(time, d).map(s => s.jam ?? -1)])) as Record<Day, number[]>;
  const teamIds = new Set(teachers.filter(t => t.type === 'team').map(t => t.id));
  const jointOk = new Set(subjects.filter(s => s.jointOk).map(s => s.id));
  const prefOf = new Map(subjects.map(s => [s.id, s.preferredBlock || 2]));
  const minOf = new Map(subjects.map(s => [s.id, s.minBlock ?? 1]));
  const splitOf = new Map(subjects.map(s => [s.id, s.splittable ?? true]));
  const winOf: WinMap = new Map(subjects.map(s => [s.id, {
    days: s.allowedDays?.length ? new Set(s.allowedDays) : null,
    jams: s.allowedJams?.length ? new Set(s.allowedJams) : null,
  }]));
  const pairGroups = subjects.flatMap(s => (s.jointPairs ?? []).map(group => ({ subjectId: s.id, group })));

  const mkBlock = (a: Assignment, size: number): Block =>
    ({ rombelId: a.rombelId, subjectId: a.subjectId, teacherId: a.teacherId, size, key: `${a.rombelId}|${a.subjectId}` });
  const sizesOf = (a: Assignment) =>
    splitBlocks(a.jp, prefOf.get(a.subjectId) ?? 2, minOf.get(a.subjectId) ?? 1, splitOf.get(a.subjectId) ?? true);

  // Designated joint pairs: bind same-teacher members' blocks index-wise (soft — degrades if unseatable)
  const blocks: Block[] = [];
  const jointBlocks: JointBlock[] = [];
  const asgAt = new Map(assignments.map(a => [`${a.subjectId}|${a.rombelId}`, a]));
  const paired = new Set<Assignment>();
  for (const s of subjects) {
    (s.jointPairs ?? []).forEach((group, gi) => {
      if (group.length < 2) return;
      const all = group.map(rid => asgAt.get(`${s.id}|${rid}`))
        .filter((a): a is Assignment => !!a && a.jp > 0 && !!a.teacherId && !a.pinnedSlots?.length);
      const byTch = new Map<string, Assignment[]>();
      for (const a of all) byTch.set(a.teacherId, [...(byTch.get(a.teacherId) ?? []), a]);
      for (const [tch, mem] of byTch) {
        if (mem.length < 2) continue;
        mem.forEach(a => paired.add(a));
        const per = mem.map(a => sizesOf(a).sort((x, y) => y - x));
        for (let i = 0, n = Math.max(...per.map(x => x.length)); i < n; i++) {
          const present = per.map(l => l[i]).filter((v): v is number => v !== undefined);
          if (present.length === mem.length) {
            const minSz = Math.min(...present);
            jointBlocks.push({ rombelIds: mem.map(a => a.rombelId), subjectId: s.id, teacherId: tch, size: minSz, groupId: `${s.id}|${gi}|${i}|${tch}` });
            mem.forEach((a, mi) => { if (per[mi][i] > minSz) blocks.push(mkBlock(a, per[mi][i] - minSz)); });
          } else {
            mem.forEach((a, mi) => { if (per[mi][i] !== undefined) blocks.push(mkBlock(a, per[mi][i])); });
          }
        }
      }
    });
  }
  for (const a of assignments) {
    if (!a.teacherId || a.jp <= 0 || paired.has(a)) continue;
    if (a.pinnedSlots?.length) {
      blocks.push({ ...mkBlock(a, a.jp), pinned: a.pinnedSlots });
      continue;
    }
    for (const size of sizesOf(a)) blocks.push(mkBlock(a, size));
  }

  let best: SolverResult | null = null;

  for (let seed = 0; seed < seeds; seed++) {
    const rnd = mulberry(seed + 1);
    const res = attempt(blocks, jointBlocks, rombelIds, slotIdxs, jamOf, teamIds, jointOk, winOf, pairGroups, locked, rnd, repairRounds);
    if (!best || res.score < best.score) best = res;
    if (best.score === 0 && best.unplaced.length === 0 && best.clashes.length === 0) break;
  }
  return best!;
}

interface Placement {
  cells: ScheduleCell[];
  occupancy: Map<string, Map<string, Set<string>>>; // day|slot -> teacherId -> subjectIds
  rombelOcc: Set<string>;              // rombelId|day|slotIdx — one cell per rombel slot
  subjectDays: Map<string, Set<Day>>;  // block key -> days used (soft)
  teacherDayLoad: Map<string, number>; // teacherId|day -> jp
}

function attempt(
  blocks: Block[], jointBlocks: JointBlock[], rombelIds: string[], slotIdxs: Record<Day, number[]>,
  jamOf: Record<Day, number[]>,
  teamIds: Set<string>, jointOk: Set<string>, winOf: WinMap,
  pairGroups: { subjectId: string; group: string[] }[],
  locked: ScheduleCell[], rnd: () => number, repairRounds: number,
): SolverResult {
  const p: Placement = { cells: [], occupancy: new Map(), rombelOcc: new Set(), subjectDays: new Map(), teacherDayLoad: new Map() };

  // Seed locked cells into occupancy
  for (const c of locked) {
    p.cells.push(c);
    occupy(p, c.rombelId, c.subjectId, c.teacherId, c.day, c.slotIdx, teamIds, jointOk);
  }

  // Pinned blocks first
  const unplacedBlocks: Block[] = [];
  const freeBlocks: Block[] = [];
  for (const b of blocks) {
    if (b.pinned) {
      // a pin already covered by a matching locked cell counts as satisfied
      const preset = (pin: { day: Day; slotIdx: number }) =>
        p.cells.some(c => c.rombelId === b.rombelId && c.day === pin.day && c.slotIdx === pin.slotIdx && c.subjectId === b.subjectId);
      let ok = true;
      for (const pin of b.pinned)
        if (!preset(pin)) ok &&= canOccupy(p, b.rombelId, b.teacherId, b.subjectId, pin.day, pin.slotIdx, teamIds, jointOk);
      if (ok)
        for (const pin of b.pinned) {
          if (preset(pin)) continue;
          p.cells.push({ rombelId: b.rombelId, day: pin.day, slotIdx: pin.slotIdx, subjectId: b.subjectId, teacherId: b.teacherId, locked: true });
          occupy(p, b.rombelId, b.subjectId, b.teacherId, pin.day, pin.slotIdx, teamIds, jointOk);
        }
      else unplacedBlocks.push(b);
    } else freeBlocks.push(b);
  }

  // Designated joint pairs next (most constrained), then free blocks large-first
  const unplacedJoints: JointBlock[] = [];
  for (const jb of [...jointBlocks].sort((a, b) => b.size - a.size || rnd() - 0.5)) {
    const cands = jointCandidates(jb, slotIdxs, jamOf, p, teamIds, jointOk, winOf, rnd);
    if (cands.length) {
      const pick = cands[Math.floor(rnd() * cands.length)];
      placeJoint(p, jb, pick.day, pick.start, teamIds, jointOk);
    } else unplacedJoints.push(jb);
  }

  freeBlocks.sort((a, b) => b.size - a.size || rnd() - 0.5);

  for (const b of freeBlocks) {
    const cands = candidates(b, slotIdxs, jamOf, p, teamIds, jointOk, winOf, rnd);
    if (cands.length === 0) {
      unplacedBlocks.push(b);
      continue;
    }
    const pick = cands[Math.floor(rnd() * cands.length)];
    placeBlock(p, b, pick.day, pick.start, slotIdxs, teamIds, jointOk);
  }

  // Repair: min-conflicts on clashes
  for (let r = 0; r < repairRounds; r++) {
    const cl = findClashes(p.cells, teamIds, jointOk);
    if (cl.length === 0) break;
    const clash = cl[Math.floor(rnd() * cl.length)];
    const victim = clash.cells[Math.floor(rnd() * clash.cells.length)];
    moveBlock(p, victim, slotIdxs, jamOf, teamIds, jointOk, winOf, rnd);
  }

  // Leftover retry: direct place, else evict-and-swap — iterate until stable.
  // Joint blocks retry co-placement, else degrade into member free blocks.
  const seated = new Set<Block>();
  for (let iter = 0, progress = true; iter < 4 && progress; iter++) {
    progress = false;
    for (const jb of [...unplacedJoints]) {
      const cands = jointCandidates(jb, slotIdxs, jamOf, p, teamIds, jointOk, winOf, rnd);
      if (cands.length) {
        placeJoint(p, jb, cands[0].day, cands[0].start, teamIds, jointOk);
        unplacedJoints.splice(unplacedJoints.indexOf(jb), 1);
        progress = true;
      } else {
        unplacedJoints.splice(unplacedJoints.indexOf(jb), 1);
        for (const rid of jb.rombelIds)
          unplacedBlocks.push({ rombelId: rid, subjectId: jb.subjectId, teacherId: jb.teacherId, size: jb.size, key: `${rid}|${jb.subjectId}` });
        progress = true;
      }
    }
    for (const b of unplacedBlocks) {
      if (seated.has(b) || b.pinned) continue; // pinned failures stay flagged
      const cands = candidates(b, slotIdxs, jamOf, p, teamIds, jointOk, winOf, rnd);
      if (cands.length) {
        placeBlock(p, b, cands[0].day, cands[0].start, slotIdxs, teamIds, jointOk);
        seated.add(b); progress = true;
      } else if (evictAndPlace(p, b, slotIdxs, jamOf, teamIds, jointOk, winOf, rnd)) {
        seated.add(b); progress = true;
      }
    }
  }
  const unplaced = unplacedBlocks.filter(b => !seated.has(b))
    .map(b => ({ rombelId: b.rombelId, subjectId: b.subjectId, jp: b.size }));

  const clashes = findClashes(p.cells, teamIds, jointOk).map(c => ({
    day: c.day, slotIdx: c.slotIdx, teacherId: c.teacherId,
    rombelIds: c.cells.map(x => x.rombelId),
  }));
  return {
    cells: p.cells, unplaced, clashes,
    score: clashes.length * 100 + unplaced.reduce((n, u) => n + u.jp * 10, 0) + softCost(p) + jointPenalty(p.cells, pairGroups) * 10,
    attempts: 0,
  };
}

function occupy(p: Placement, rombelId: string, subjectId: string, teacherId: string, day: Day, slotIdx: number, teamIds: Set<string>, _jointOk: Set<string>) {
  p.rombelOcc.add(`${rombelId}|${day}|${slotIdx}`);
  if (!teamIds.has(teacherId)) {
    const k = tkey(day, slotIdx);
    if (!p.occupancy.has(k)) p.occupancy.set(k, new Map());
    const at = p.occupancy.get(k)!;
    if (!at.has(teacherId)) at.set(teacherId, new Set());
    at.get(teacherId)!.add(subjectId);
  }
  const dk = `${teacherId}|${day}`;
  p.teacherDayLoad.set(dk, (p.teacherDayLoad.get(dk) ?? 0) + 1);
  const sk = `${rombelId}|${subjectId}`;
  if (!p.subjectDays.has(sk)) p.subjectDays.set(sk, new Set());
  p.subjectDays.get(sk)!.add(day);
}

function unoccupy(p: Placement, rombelId: string, subjectId: string, teacherId: string, day: Day, slotIdx: number, teamIds: Set<string>, _jointOk: Set<string>) {
  p.rombelOcc.delete(`${rombelId}|${day}|${slotIdx}`);
  if (!teamIds.has(teacherId)) {
    const at = p.occupancy.get(tkey(day, slotIdx));
    const subs = at?.get(teacherId);
    if (subs) {
      subs.delete(subjectId);
      if (subs.size === 0) at!.delete(teacherId);
    }
  }
  const dk = `${teacherId}|${day}`;
  p.teacherDayLoad.set(dk, (p.teacherDayLoad.get(dk) ?? 1) - 1);
  const sk = `${rombelId}|${subjectId}`;
  // recompute day membership lazily — remove only if no other cell remains
  const still = p.cells.some(c => c.rombelId === rombelId && c.subjectId === subjectId && c.day === day);
  if (!still) p.subjectDays.get(sk)?.delete(day);
}

/** Teacher free at (day,slot)? True if absent, a team, or every existing cell is the same jointOk subject. */
const teacherFree = (p: Placement, teacherId: string, subjectId: string, day: Day, slotIdx: number, teamIds: Set<string>, jointOk: Set<string>) => {
  if (teamIds.has(teacherId)) return true;
  const subs = p.occupancy.get(tkey(day, slotIdx))?.get(teacherId);
  if (!subs) return true;
  return jointOk.has(subjectId) && subs.size === 1 && subs.has(subjectId);
};

const canOccupy = (p: Placement, rombelId: string, teacherId: string, subjectId: string, day: Day, slotIdx: number, teamIds: Set<string>, jointOk: Set<string>) =>
  !p.rombelOcc.has(`${rombelId}|${day}|${slotIdx}`) &&
  teacherFree(p, teacherId, subjectId, day, slotIdx, teamIds, jointOk);

/** Subject's day/jam window: run allowed iff day ∈ allowedDays and every slot's jam ∈ allowedJams (when set). */
const windowOk = (subjectId: string, day: Day, run: number[], jamOf: Record<Day, number[]>, winOf: WinMap) => {
  const w = winOf.get(subjectId);
  if (!w) return true;
  if (w.days && !w.days.has(day)) return false;
  if (w.jams && run.some(s => !w.jams!.has(jamOf[day][s]))) return false;
  return true;
};

/** Contiguous runs of `size` schedulable slots within each day for this rombel. */
function candidates(b: Block, slotIdxs: Record<Day, number[]>, jamOf: Record<Day, number[]>, p: Placement, teamIds: Set<string>, jointOk: Set<string>, winOf: WinMap, rnd: () => number) {
  const out: { day: Day; start: number; cost: number }[] = [];
  for (const day of DAYS) {
    const idxs = slotIdxs[day];
    for (let i = 0; i + b.size <= idxs.length; i++) {
      const run = idxs.slice(i, i + b.size);
      // contiguous in the day's slot array? lesson slots may be separated by breaks — require consecutive indexes
      if (run[run.length - 1] - run[0] !== b.size - 1) continue;
      if (!windowOk(b.subjectId, day, run, jamOf, winOf)) continue;
      if (run.every(s => canOccupy(p, b.rombelId, b.teacherId, b.subjectId, day, s, teamIds, jointOk))) {
        let cost = 0;
        if (p.subjectDays.get(b.key)?.has(day)) cost += 50; // same subject same day
        cost += (p.teacherDayLoad.get(`${b.teacherId}|${day}`) ?? 0) * 2; // teacher daily load
        out.push({ day, start: run[0], cost: cost + rnd() * 5 });
      }
    }
  }
  out.sort((a, c) => a.cost - c.cost);
  // keep only near-best candidates to bias quality while retaining randomness
  return out.filter(c => c.cost <= out[0].cost + 4);
}

function placeBlock(p: Placement, b: Block, day: Day, startSlotIdx: number, _s: Record<Day, number[]>, teamIds: Set<string>, jointOk: Set<string>) {
  for (let s = startSlotIdx; s < startSlotIdx + b.size; s++) {
    p.cells.push({ rombelId: b.rombelId, day, slotIdx: s, subjectId: b.subjectId, teacherId: b.teacherId });
    occupy(p, b.rombelId, b.subjectId, b.teacherId, day, s, teamIds, jointOk);
  }
}

/** Candidate runs for a joint block: every rombel in the group must be free at every slot. */
function jointCandidates(jb: JointBlock, slotIdxs: Record<Day, number[]>, jamOf: Record<Day, number[]>, p: Placement, teamIds: Set<string>, jointOk: Set<string>, winOf: WinMap, rnd: () => number) {
  const out: { day: Day; start: number; cost: number }[] = [];
  for (const day of DAYS) {
    const idxs = slotIdxs[day];
    for (let i = 0; i + jb.size <= idxs.length; i++) {
      const run = idxs.slice(i, i + jb.size);
      if (run[run.length - 1] - run[0] !== jb.size - 1) continue;
      if (!windowOk(jb.subjectId, day, run, jamOf, winOf)) continue;
      if (jb.rombelIds.every(rid => run.every(s => canOccupy(p, rid, jb.teacherId, jb.subjectId, day, s, teamIds, jointOk)))) {
        let cost = (p.teacherDayLoad.get(`${jb.teacherId}|${day}`) ?? 0) * 2;
        for (const rid of jb.rombelIds)
          if (p.subjectDays.get(`${rid}|${jb.subjectId}`)?.has(day)) cost += 50;
        out.push({ day, start: run[0], cost: cost + rnd() * 5 });
      }
    }
  }
  out.sort((a, c) => a.cost - c.cost);
  return out.filter(c => c.cost <= out[0].cost + 4);
}

function placeJoint(p: Placement, jb: JointBlock, day: Day, startSlotIdx: number, teamIds: Set<string>, jointOk: Set<string>) {
  for (const rid of jb.rombelIds)
    for (let s = startSlotIdx; s < startSlotIdx + jb.size; s++) {
      p.cells.push({ rombelId: rid, day, slotIdx: s, subjectId: jb.subjectId, teacherId: jb.teacherId, joint: jb.groupId });
      occupy(p, rid, jb.subjectId, jb.teacherId, day, s, teamIds, jointOk);
    }
}

/** Soft penalty: cells of a paired subject at slots where not all group members share the slot. */
function jointPenalty(cells: ScheduleCell[], pairGroups: { subjectId: string; group: string[] }[]): number {
  let pen = 0;
  for (const pg of pairGroups) {
    const at = new Map<string, Set<string>>();
    for (const c of cells)
      if (c.subjectId === pg.subjectId && pg.group.includes(c.rombelId)) {
        const k = tkey(c.day, c.slotIdx);
        if (!at.has(k)) at.set(k, new Set());
        at.get(k)!.add(c.rombelId);
      }
    for (const [, set] of at) if (set.size < pg.group.length) pen += set.size;
  }
  return pen;
}

/** Move one cell's whole block (same rombel+subject+day contiguous run) elsewhere. */
function moveBlock(p: Placement, cell: ScheduleCell, slotIdxs: Record<Day, number[]>, jamOf: Record<Day, number[]>, teamIds: Set<string>, jointOk: Set<string>, winOf: WinMap, rnd: () => number) {
  if (cell.locked || cell.joint) return;
  // gather its block: contiguous same rombel+subject cells on that day
  const same = p.cells
    .filter(c => c.rombelId === cell.rombelId && c.subjectId === cell.subjectId && c.day === cell.day && !c.locked)
    .sort((a, b) => a.slotIdx - b.slotIdx);
  // contiguous run containing cell
  const run: ScheduleCell[] = [cell];
  for (const c of same) if (c.slotIdx === cell.slotIdx - 1) run.unshift(c);
  for (const c of same) if (c.slotIdx === cell.slotIdx + 1) run.push(c);
  const b: Block = { rombelId: cell.rombelId, subjectId: cell.subjectId, teacherId: cell.teacherId, size: run.length, key: `${cell.rombelId}|${cell.subjectId}` };
  for (const c of run) unoccupy(p, c.rombelId, c.subjectId, c.teacherId, c.day, c.slotIdx, teamIds, jointOk);
  const cands = candidates(b, slotIdxs, jamOf, p, teamIds, jointOk, winOf, rnd).filter(cd => !(cd.day === cell.day && cd.start === run[0].slotIdx));
  if (cands.length === 0) {
    // revert
    for (const c of run) occupy(p, c.rombelId, c.subjectId, c.teacherId, c.day, c.slotIdx, teamIds, jointOk);
    return;
  }
  p.cells = p.cells.filter(c => !run.includes(c));
  const pick = cands[Math.floor(rnd() * cands.length)];
  placeBlock(p, b, pick.day, pick.start, slotIdxs, teamIds, jointOk);
}

/** Seat an unplaced block by evicting the occupant runs at a candidate position
 *  (≤2 runs) and re-placing each elsewhere. Rolls back fully on failure.
 *  `forbid` marks a reserved slot range that evicted runs must not re-enter. */
function evictAndPlace(
  p: Placement, b: Block, slotIdxs: Record<Day, number[]>, jamOf: Record<Day, number[]>,
  teamIds: Set<string>, jointOk: Set<string>, winOf: WinMap, rnd: () => number,
  forbid?: { day: Day; start: number; end: number }, depth = 0,
): boolean {
  const overlaps = (day: Day, start: number, size: number, z: { day: Day; start: number; end: number }) =>
    day === z.day && start <= z.end && start + size > z.start;
  for (const day of DAYS) {
    const idxs = slotIdxs[day];
    for (let i = 0; i + b.size <= idxs.length; i++) {
      const target = idxs.slice(i, i + b.size);
      if (target[target.length - 1] - target[0] !== b.size - 1) continue;
      if (forbid && overlaps(day, target[0], b.size, forbid)) continue;
      if (!windowOk(b.subjectId, day, target, jamOf, winOf)) continue;
      if (!target.every(s => teacherFree(p, b.teacherId, b.subjectId, day, s, teamIds, jointOk))) continue;
      // distinct contiguous occupant runs covering the target slots
      const runs: ScheduleCell[][] = [];
      for (const s of target) {
        const occ = p.cells.find(c => c.rombelId === b.rombelId && c.day === day && c.slotIdx === s);
        if (!occ || runs.some(r => r.includes(occ))) continue;
        const same = p.cells
          .filter(c => c.rombelId === occ.rombelId && c.subjectId === occ.subjectId && c.day === day)
          .sort((x, y) => x.slotIdx - y.slotIdx);
        // expand to the maximal contiguous run — a single ±1 step leaves
        // overlapping runs (shared cells) for blocks longer than 2 slots
        const rr: ScheduleCell[] = [occ];
        for (let grew = true; grew;) {
          grew = false;
          for (const c of same) {
            if (rr.includes(c)) continue;
            if (c.slotIdx === rr[0].slotIdx - 1) { rr.unshift(c); grew = true; }
            else if (c.slotIdx === rr[rr.length - 1].slotIdx + 1) { rr.push(c); grew = true; }
          }
        }
        runs.push(rr);
      }
      if (runs.length > 2 || runs.some(r => r.some(c => c.locked || c.joint))) continue;
      const evicted = [...new Set(runs.flat())];
      p.cells = p.cells.filter(c => !evicted.includes(c));
      const mark = p.cells.length;
      for (const c of evicted) unoccupy(p, c.rombelId, c.subjectId, c.teacherId, c.day, c.slotIdx, teamIds, jointOk);
      let ok = true;
      const zone = { day, start: target[0], end: target[target.length - 1] };
      for (const r of runs) {
        const rb: Block = { rombelId: r[0].rombelId, subjectId: r[0].subjectId, teacherId: r[0].teacherId, size: r.length, key: `${r[0].rombelId}|${r[0].subjectId}` };
        const rc = candidates(rb, slotIdxs, jamOf, p, teamIds, jointOk, winOf, rnd)
          .filter(cd => !overlaps(cd.day, cd.start, rb.size, zone) && !(forbid && overlaps(cd.day, cd.start, rb.size, forbid)));
        if (rc.length) {
          const pick = rc[Math.floor(rnd() * rc.length)];
          placeBlock(p, rb, pick.day, pick.start, slotIdxs, teamIds, jointOk);
        } else if (depth < 1 && evictAndPlace(p, rb, slotIdxs, jamOf, teamIds, jointOk, winOf, rnd, zone, depth + 1)) {
          // seated by deeper swap
        } else { ok = false; break; }
      }
      if (ok) {
        placeBlock(p, b, day, target[0], slotIdxs, teamIds, jointOk);
        return true;
      }
      // rollback — slice, not length=, so a shorter array can never grow holes
      for (const c of p.cells.slice(mark)) unoccupy(p, c.rombelId, c.subjectId, c.teacherId, c.day, c.slotIdx, teamIds, jointOk);
      p.cells = p.cells.slice(0, mark);
      for (const c of evicted) { p.cells.push(c); occupy(p, c.rombelId, c.subjectId, c.teacherId, c.day, c.slotIdx, teamIds, jointOk); }
    }
  }
  return false;
}

function findClashes(cells: ScheduleCell[], teamIds: Set<string>, jointOk: Set<string>) {
  const m = new Map<string, ScheduleCell[]>();
  for (const c of cells) {
    if (teamIds.has(c.teacherId)) continue;
    const k = `${c.day}|${c.slotIdx}|${c.teacherId}`;
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(c);
  }
  const out: { day: Day; slotIdx: number; teacherId: string; cells: ScheduleCell[] }[] = [];
  for (const [k, cs] of m)
    if (cs.length > 1 && !(cs.every(c => c.subjectId === cs[0].subjectId) && jointOk.has(cs[0].subjectId))) {
      const [day, s, t] = k.split('|');
      out.push({ day: day as Day, slotIdx: +s, teacherId: t, cells: cs });
    }
  return out;
}

/** Soft cost: heavy teacher days. */
function softCost(p: Placement): number {
  let cost = 0;
  for (const [, load] of p.teacherDayLoad) if (load > 5) cost += (load - 5) * 3;
  return cost;
}

function mulberry(a: number) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
