import { seedSemester, seedAppData } from './src/seed';
import { solve, splitBlocks, SolverInput } from './src/lib/solver';
import { materializeWeek } from './src/lib/template';
import { teacherClashes } from './src/lib/curriculum';

const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
console.log('splitBlocks:');
console.log(' (3,2,1) =', splitBlocks(3, 2, 1), '(want [2,1])');
console.log(' (4,2,2) =', splitBlocks(4, 2, 2), '(want [2,2])');
console.log(' (3,2,2) =', splitBlocks(3, 2, 2), '(want [3])');
console.log(' (2,1)   =', splitBlocks(2, 1), '(want [1,1])');
console.log(' (3,2,no) =', splitBlocks(3, 2, 1, false), '(want [3])');
console.log(' (5,2,2) =', splitBlocks(5, 2, 2), '(want [2,3])');

const data = seedAppData();
const sem = seedSemester();
const input: SolverInput = {
  assignments: sem.assignments.filter(a => a.jp > 0 && a.teacherId),
  rombelIds: data.rombels.map(r => r.id),
  subjects: data.subjects,
  teachers: data.teachers,
  time: sem.time,
  locked: [],
};

const t0 = Date.now();
const r = solve(input, 80, 600);
console.log(`\nsolve: ${r.cells.length} cells, ${r.unplaced.length} unplaced, ${r.clashes.length} clashes, score ${r.score}, ${Date.now() - t0}ms`);
console.log('unplaced:', r.unplaced.map(u => `${u.rombelId}:${u.subjectId}(${u.jp})`).join(' ') || 'none');

// Verify ARB: every ARB cell belongs to a contiguous same-day run of size 2
const week = materializeWeek(sem.time);
const arb = data.subjects.find(s => s.code === 'ARB')!;
let arbOk = true;
for (const c of r.cells.filter(c => c.subjectId === arb.id)) {
  const sameDay = r.cells.filter(x => x.rombelId === c.rombelId && x.subjectId === arb.id && x.day === c.day).map(x => x.slotIdx).sort((a, b) => a - b);
  // find run containing c
  const runs: number[][] = [];
  for (const i of sameDay) {
    const last = runs[runs.length - 1];
    if (last && last[last.length - 1] === i - 1) last.push(i); else runs.push([i]);
  }
  const myRun = runs.find(run => run.includes(c.slotIdx))!;
  if (myRun.length < 2) { arbOk = false; console.log('ARB singleton at', c.rombelId, c.day, c.slotIdx, 'day runs:', sameDay); }
}
console.log('ARB all runs >= 2:', arbOk);

// Verify PJK: all cells on SENIN-SELASA-RABU
const pjk = data.subjects.find(s => s.code === 'PJK')!;
const pjkBad = r.cells.filter(c => c.subjectId === pjk.id && !['SENIN', 'SELASA', 'RABU'].includes(c.day));
console.log('PJK outside SENIN-RABU:', pjkBad.length);

// TIK pair alignment
const tik = data.subjects.find(s => s.code === 'TIK')!;
const tikCells = r.cells.filter(c => c.subjectId === tik.id);
const slotKey = (c: typeof tikCells[0]) => `${c.day}|${c.slotIdx}`;
const tikBySlot = new Map<string, typeof tikCells>();
for (const c of tikCells) { const k = slotKey(c); tikBySlot.set(k, [...(tikBySlot.get(k) ?? []), c]); }
const aligned = [...tikBySlot.values()].filter(cs => cs.length === 2).length;
console.log(`TIK: ${tikCells.length} cells, ${aligned} aligned pairs (${tikBySlot.size} slots used)`);

// clashes on final result
const cl = teacherClashes(r.cells, data.teachers, data.subjects);
console.log('teacherClashes on result:', cl.length);
