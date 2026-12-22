import * as XLSX from 'xlsx';
import { Assignment, Day, DAYS, Rombel, ScheduleCell, Semester, Subject, Teacher, TimeConfig, uid } from '../types';
import { matchName, matchSubject } from './aliases';
import { materializeWeek } from './template';

export async function readWorkbook(file: File): Promise<XLSX.WorkBook> {
  const buf = await file.arrayBuffer();
  return XLSX.read(buf, { type: 'array' });
}

export const rows = (wb: XLSX.WorkBook, name: string): string[][] => {
  const ws = wb.Sheets[name];
  if (!ws) return [];
  return (XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) as unknown[][]).map(r =>
    r.map(c => (c == null ? '' : String(c).trim())));
};

/** Normalize a class label: 'VIII-B'/'VIIIB'/'VIII B' -> 'VIIIB', 'X-A'/'XA' -> 'XA'. */
export const normRombel = (s: string): string =>
  s.toUpperCase().replace(/[^A-Z0-9]/g, '');

export function findRombel(rombels: Rombel[], label: string): Rombel | undefined {
  const n = normRombel(label);
  return rombels.find(r => normRombel(r.label) === n) ||
    rombels.find(r => normRombel(r.label).startsWith(n)) ||
    rombels.find(r => n.startsWith(normRombel(r.label)));
}

const DAY_ALIASES: Record<string, Day> = {
  SENIN: 'SENIN', SELASA: 'SELASA', RABU: 'RABU', KAMIS: 'KAMIS',
  "JUM'AT": 'JUMAT', JUMAT: 'JUMAT', SABTU: 'SABTU',
};

export interface ImportReport {
  teachers: { added: string[]; matched: string[] };
  subjects: { added: string[]; matched: string[] };
  curriculumCells: number;
  assignments: number;
  scheduleCells: number;
  dropped: string[];
}

/** Parse the Kode sheet → teacher/subject stubs. */
export function parseKode(ws: string[][]) {
  const teachers: { code: string; name: string; type: Teacher['type'] }[] = [];
  const subjects: { code: string; name: string }[] = [];
  for (const r of ws.slice(1)) {
    const [, tipe, nama, kode] = r;
    if (!nama) continue;
    if (tipe === 'Ustadz') teachers.push({ code: kode || '?', name: nama, type: 'ustadz' });
    else if (tipe === 'Ustadzah') teachers.push({ code: kode || '?', name: nama, type: 'ustadzah' });
    else if (tipe === 'Mapel') subjects.push({ code: kode || '?', name: nama });
    else if (/tim tahfizh/i.test(nama)) teachers.push({ code: 'TT', name: nama, type: 'team' });
  }
  return { teachers, subjects };
}

/** Merge parsed masters into existing lists; returns report + new arrays. */
export function mergeMasters(
  subjects: Subject[], teachers: Teacher[],
  parsed: ReturnType<typeof parseKode>, report: ImportReport,
) {
  const outS = [...subjects];
  const outT = [...teachers];
  for (const p of parsed.subjects) {
    const hit = matchSubject(outS, p.name) || matchSubject(outS, p.code);
    if (hit) report.subjects.matched.push(p.name);
    else {
      outS.push({ id: uid(), code: p.code, name: p.name, aliases: [], category: 'umum', preferredBlock: 2 });
      report.subjects.added.push(p.name);
    }
  }
  for (const p of parsed.teachers) {
    const hit = matchName(outT, p.name) || outT.find(t => t.code === p.code);
    if (hit) report.teachers.matched.push(p.name);
    else {
      outT.push({ id: uid(), code: p.code, name: p.name, type: p.type, duties: {}, active: true });
      report.teachers.added.push(p.name);
    }
  }
  return { subjects: outS, teachers: outT };
}

/** Struktur 44 JP Jenjang: header row has class labels at odd cols; rows = subject + JP per class. */
export function parseJenjang(ws: string[][], subjects: Subject[], rombels: Rombel[],
  report: ImportReport): Semester['curriculum'] {
  const curr: Semester['curriculum'] = {};
  if (ws.length < 3) return curr;
  // header row 0: labels at columns 2.. ; each label occupies one column (jenjang sheet) or pair (formasi)
  const colRombel: { col: number; r: Rombel }[] = [];
  ws[0].forEach((h, col) => {
    if (col < 2) return;
    const r = findRombel(rombels, h);
    if (r) colRombel.push({ col, r });
  });
  for (const row of ws.slice(2)) {
    const subj = matchSubject(subjects, row[1]);
    if (!subj) continue;
    if (!curr[subj.id]) curr[subj.id] = {};
    for (const { col, r } of colRombel) {
      const jp = Number(row[col]);
      if (!isNaN(jp)) curr[subj.id][r.id] = jp;
      report.curriculumCells++;
    }
  }
  return curr;
}

/** Formasi sheet: subject rows × rombel (Guru|JP) pairs. */
export function parseFormasi(ws: string[][], subjects: Subject[], teachers: Teacher[],
  rombels: Rombel[]): Assignment[] {
  const out: Assignment[] = [];
  if (ws.length < 3) return out;
  const pairs: { guruCol: number; jpCol: number; r: Rombel }[] = [];
  ws[0].forEach((h, col) => {
    const r = findRombel(rombels, h);
    if (r) pairs.push({ guruCol: col, jpCol: col + 1, r });
  });
  for (const row of ws.slice(2)) {
    const subj = matchSubject(subjects, row[1]);
    if (!subj || /total/i.test(row[1])) continue;
    for (const p of pairs) {
      const guru = row[p.guruCol];
      const jp = Number(row[p.jpCol]);
      const t = guru && guru !== '0' ? matchName(teachers, guru) : undefined;
      if (t && jp > 0)
        out.push({ subjectId: subj.id, rombelId: p.r.id, teacherId: t.id, jp });
    }
  }
  return out;
}

/** Pengampu sheet: No.|Kelas|Mapel|Nama grouped by class. */
export function parsePengampu(ws: string[][], subjects: Subject[], teachers: Teacher[],
  rombels: Rombel[], curr: Semester['curriculum'], report: ImportReport): Assignment[] {
  const out: Assignment[] = [];
  for (const row of ws.slice(1)) {
    const [, kelas, mapel, nama] = row;
    if (!kelas || !mapel || !nama) continue;
    const r = findRombel(rombels, kelas);
    const subj = matchSubject(subjects, mapel);
    const t = matchName(teachers, nama);
    if (!r || !subj || !t) {
      report.dropped.push(`Pengampu: ${kelas} ${mapel} ${nama}`);
      continue;
    }
    const jp = curr[subj.id]?.[r.id] ?? 1; // extras default to 1 JP (Jurnal rule)
    out.push({ subjectId: subj.id, rombelId: r.id, teacherId: t.id, jp });
  }
  return out;
}

/** Scheduler sheet: class rows + Asatidz rows; headers 'Senin 3'.. map by jam number. */
export function parseScheduler(ws: string[][], subjects: Subject[], teachers: Teacher[],
  rombels: Rombel[], tc: TimeConfig, report: ImportReport): ScheduleCell[] {
  const week = materializeWeek(tc);
  const byJam: Record<Day, Map<number, number>> = {} as never;
  for (const d of DAYS) {
    byJam[d] = new Map();
    week[d].forEach((s, i) => { if (s.jam && s.schedulable) byJam[d].set(s.jam, i); });
  }
  // column map: col -> {day, jam}
  const colMap: { col: number; day: Day; jam: number }[] = [];
  ws[0].forEach((h, col) => {
    const m = h.match(/^(Senin|Selasa|Rabu|Kamis|Jum'?at|Sabtu)\s+(\d+)$/i);
    if (m) colMap.push({ col, day: DAY_ALIASES[m[1].toUpperCase()], jam: +m[2] });
  });
  const out: ScheduleCell[] = [];
  for (let i = 1; i < ws.length; i++) {
    const label = ws[i][0];
    if (!label || /^asatidz/i.test(label)) continue;
    const r = findRombel(rombels, label.replace(/\s/g, ''));
    const asatidzRow = ws[i + 1]?.[0]?.toLowerCase().startsWith('asatidz') ? ws[i + 1] : null;
    if (!r || !asatidzRow) continue;
    for (const { col, day, jam } of colMap) {
      const subjName = ws[i][col];
      const tName = asatidzRow[col];
      const slotIdx = byJam[day].get(jam);
      if (slotIdx === undefined) {
        if (subjName && subjName !== '0' && subjName !== '0.0')
          report.dropped.push(`${r.label} ${day} jam${jam}: ${subjName} (no slot)`);
        continue;
      }
      const subj = matchSubject(subjects, subjName);
      const t = matchName(teachers, tName);
      if (subj && t)
        out.push({ rombelId: r.id, day, slotIdx, subjectId: subj.id, teacherId: t.id, locked: true });
      else if (subjName) report.dropped.push(`${r.label} ${day} jam${jam}: ${subjName}/${tName}`);
    }
    i++; // skip asatidz row
  }
  return out;
}
