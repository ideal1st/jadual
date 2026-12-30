import {
  AppData, Assignment, Day, Rombel, ScheduleCell, Semester, Subject, Teacher,
} from './types';
import { defaultTimeConfig, lessonSlotIndexes } from './lib/template';

// ---------- Master data (from both workbooks' Kode sheets) ----------

const S = (
  code: string, name: string, category: Subject['category'], aliases: string[] = [],
  nameAr?: string, preferredBlock = 2, jointOk = false,
  extra?: Partial<Subject>,
): Subject => ({ id: `sub_${code}`, code, name, aliases, nameAr, category, preferredBlock, jointOk, ...extra });

export const SEED_SUBJECTS: Subject[] = [
  S('AQD', 'Aqidah', 'syari-arab'),
  S('ADA', 'Adab & Akhlaq', 'syari-arab', ['Adab & Akhlak']),
  S('FQH', 'Fiqih', 'syari-arab'),
  S('USF', 'Ushul Fiqih', 'syari-arab'),
  S('SRH', 'Siroh', 'syari-arab', [], 'سير علماء السلف'),
  S('HDT', 'Hadits', 'syari-arab', [], 'الحديث'),
  S('MTH', 'Mustholah Hadits', 'syari-arab'),
  S('ADB', 'Adab Arabi', 'syari-arab'),
  S('ARB', 'Bahasa Arab', 'syari-arab', ['B. Arab'], 'اللغة العربية', 2, false, { minBlock: 2 }),
  S('NHW', 'Nahwu', 'syari-arab'),
  S('SRF', 'Shorof', 'syari-arab'),
  S('BAL', 'Balaghoh', 'syari-arab'),
  S('KHA', 'Khot / Imla', 'syari-arab', ['Khot', "Khot & Imla'"], undefined, 1),
  S('TFZ', 'Tahfidz', 'tahfidz', ['Tahfizh', "Tahfizh Al-Qur'an", 'Tahfizh Al-Qur\'an']),
  S('INA', 'Bahasa Indonesia', 'umum'),
  S('ENG', 'Bahasa Inggris', 'umum'),
  S('IKP', 'Ilmu Kependidikan', 'umum', ['IKP']),
  S('MAT', 'Matematika', 'umum'),
  S('IPA', 'Ilmu Pengetahuan Alam', 'umum', ['IPA']),
  S('PJK', 'Pendidikan Jasmani, Olahraga, dan Kesehatan', 'umum', ['Penjasorkes', 'Penjaskes', 'PJOK'], undefined, 2, true,
    { allowedDays: ['SENIN', 'SELASA', 'RABU'], jointPairs: [['rmb_VII', 'rmb_X-A'], ['rmb_VIII-A', 'rmb_XI'], ['rmb_IX', 'rmb_XII']] }),
  S('JUR', 'Jurnal', 'extra', [], undefined, 1, true),
  S('TIK', 'TIK', 'extra', [], undefined, 2, true,
    { jointPairs: [['rmb_VIII-B', 'rmb_X-B']] }),
  S('KON', 'Konsultasi', 'extra'),
  S('PKM', 'IKP-PKM', 'extra', [], undefined, 2, false, { variantOf: 'sub_IKP' }),
  S('UTF', 'Ushul Tafsir', 'extra'),
  S('KHT', 'Khithobah', 'extra'),
  S('TJW', 'Tajwid', 'extra'),
];

const T = (code: string, name: string, type: Teacher['type'], waliKelasLabel?: string,
  duties: Teacher['duties'] = {}): Teacher => ({
  id: `tch_${code}`, code, name, type,
  waliKelasOf: waliKelasLabel ? `rmb_${waliKelasLabel}` : undefined,
  duties, active: true,
});

export const SEED_TEACHERS: Teacher[] = [
  T('AH', 'Ust. Abu Haqqan Priyo', 'ustadz'),
  T('FF', 'Ust. Firman Firdaus', 'ustadz'),
  T('AA', 'Ust. M. Ahga C. Antahta', 'ustadz', undefined, { tahfizh: 'SD' }),
  T('MA', 'Ust. Mohammad Alfarizi', 'ustadz', undefined, { tahfizh: 'SD' }),
  T('IR', 'Ust. Irfan Abizar', 'ustadz'),
  T('JA', 'Ust. Jumaidil Awal', 'ustadz'),
  T('FD', 'Ust. M. Ferdian D. Laksono', 'ustadz', 'X-B', { tahfizh: 'SD', lughoh: 'X-B' }),
  T('MR', 'Ust. Muhammad Rofiq', 'ustadz'),
  T('SA', 'Ust. Suryo A. Dewantoro', 'ustadz'),
  T('AS', 'Usth. Azmiyah Syahidah', 'ustadzah', 'XII', { tahfizh: 'SMP-TDP', lughoh: 'X' }),
  T('EB', 'Usth. Eka Budiarti', 'ustadzah'),
  T('ES', 'Usth. Eva Syarifah', 'ustadzah', 'VII', { tahfizh: 'SMP-TDP', lughoh: 'VII' }),
  T('FL', 'Usth. Fulanah bintu Fulan', 'ustadzah'),
  T('HU', 'Usth. Hanifah U. Ningrum', 'ustadzah', 'IX', { tahfizh: 'SMP-TDP', lughoh: 'IX' }),
  T('IA', 'Usth. Iryanti Andriyani', 'ustadzah', 'XI', { tahfizh: 'SMP-TDP' }),
  T('KN', 'Usth. Khansa Nailah', 'ustadzah', undefined, { tahfizh: 'SMP-TDP', lughoh: 'VIII' }),
  T('MI', 'Usth. Melia Istiani', 'ustadzah', 'VIII-A', { tahfizh: 'SMP-TDP' }),
  T('NA', 'Usth. Nikmatul Alifah', 'ustadzah'),
  T('NI', 'Usth. Nurul Izzah Tunnafsi', 'ustadzah', 'X-A', { tahfizh: 'SMP-TDP', lughoh: 'XI' }),
  T('TT', 'Tim Tahfidz', 'team'),
];

const R = (label: string, jenjang: Rombel['jenjang'], tingkat: string, order: number): Rombel =>
  ({ id: `rmb_${label}`, label, jenjang, tingkat, order });

export const SEED_ROMBELS: Rombel[] = [
  R('VII', 'SMP', 'VII', 0),
  R('VIII-A', 'SMP', 'VIII', 1),
  R('VIII-B', 'SMP', 'VIII', 2),
  R('IX', 'SMP', 'IX', 3),
  R('X-A', 'TDP', 'X', 4),
  R('X-B', 'TDP', 'X', 5),
  R('XI', 'TDP', 'XI', 6),
  R('XII', 'TDP', 'XII', 7),
];

// ---------- Curriculum (Struktur 44 JP Jenjang, Ganjil) ----------

const CLASS_ORDER = ['VII', 'VIII-A', 'VIII-B', 'IX', 'X-A', 'X-B', 'XI', 'XII'] as const;
const rid = (label: string) => `rmb_${label}`;

// subject code -> per-rombel JP in CLASS_ORDER
const CURR: Record<string, number[]> = {
  AQD: [3, 2, 2, 2, 2, 2, 2, 2],
  ADA: [2, 2, 2, 2, 2, 2, 2, 0],
  FQH: [3, 3, 3, 3, 3, 3, 3, 3],
  USF: [0, 0, 0, 0, 0, 0, 0, 2],
  SRH: [2, 1, 1, 1, 0, 0, 2, 2],
  HDT: [0, 0, 0, 0, 2, 2, 0, 0],
  MTH: [0, 0, 0, 0, 0, 0, 1, 2],
  ADB: [0, 0, 0, 0, 0, 0, 2, 2],
  ARB: [4, 4, 4, 4, 4, 4, 4, 4],
  NHW: [0, 2, 2, 2, 2, 2, 2, 2],
  SRF: [2, 2, 2, 2, 2, 2, 2, 2],
  BAL: [0, 0, 0, 0, 0, 0, 0, 0],
  KHA: [1, 1, 1, 1, 1, 1, 1, 0],
  TFZ: [12, 12, 12, 12, 12, 12, 12, 12],
  INA: [3, 3, 3, 3, 3, 3, 2, 2],
  ENG: [3, 3, 3, 3, 3, 3, 2, 2],
  IKP: [0, 0, 0, 0, 2, 2, 2, 2],
  MAT: [4, 4, 4, 4, 4, 4, 3, 3],
  IPA: [3, 3, 3, 3, 0, 0, 0, 0],
  PJK: [2, 2, 2, 2, 2, 2, 2, 2],
};

export function seedCurriculum(): Semester['curriculum'] {
  const c: Semester['curriculum'] = {};
  for (const [code, jps] of Object.entries(CURR)) {
    const sid = `sub_${code}`;
    c[sid] = {};
    CLASS_ORDER.forEach((lbl, i) => { c[sid][rid(lbl)] = jps[i]; });
  }
  return c;
}

// ---------- Assignments (Formasi + Pengampu extras) ----------

const A = (sub: string, rmb: string, tch: string, jp: number): Assignment =>
  ({ subjectId: `sub_${sub}`, rombelId: rid(rmb), teacherId: `tch_${tch}`, jp });

export function seedAssignments(): Assignment[] {
  const out: Assignment[] = [];
  // subject -> teacher per rombel in CLASS_ORDER ('' = not assigned)
  const F: Record<string, string[]> = {
    AQD: ['MR', 'MR', 'MR', 'MR', 'MR', 'MR', 'MR', 'MR'],
    ADA: ['KN', 'KN', 'FF', 'KN', 'FF', 'FF', 'FF', ''],
    FQH: ['AS', 'AS', 'MR', 'AS', 'AS', 'MR', 'AS', 'AS'],
    USF: ['', '', '', '', '', '', '', 'AS'],
    SRH: ['KN', 'KN', 'FD', 'KN', '', '', 'FF', 'FF'],
    HDT: ['', '', '', '', 'FF', 'FF', '', ''],
    MTH: ['', '', '', '', '', '', 'FF', 'FF'],
    ADB: ['', '', '', '', '', '', 'NI', 'NI'],
    ARB: ['ES', 'ES', 'FD', 'ES', 'ES', 'FD', 'ES', 'ES'],
    NHW: ['', 'NI', 'FD', 'NI', 'NI', 'FD', 'NI', 'NI'],
    SRF: ['KN', 'KN', 'FD', 'NI', 'NI', 'FD', 'NI', 'NI'],
    KHA: ['KN', 'KN', 'FD', 'KN', 'KN', 'FD', 'KN', ''],
    INA: ['MI', 'MI', 'JA', 'MI', 'MI', 'JA', 'MI', 'MI'],
    ENG: ['MI', 'MI', 'JA', 'MI', 'EB', 'JA', 'EB', 'EB'],
    IKP: ['', '', '', '', 'IR', 'IR', 'IR', 'IR'],
    MAT: ['EB', 'EB', 'JA', 'IA', 'IA', 'JA', 'IA', 'IA'],
    IPA: ['EB', 'EB', 'JA', 'EB', '', '', '', ''],
    // Per Pengampu/Scheduler: B-classes take TIK (SA), all others PJK (IA)
    PJK: ['IA', 'IA', '', 'IA', 'IA', '', 'IA', 'IA'],
    TIK: ['', '', 'SA', '', '', 'SA', '', ''],
  };
  for (const [sub, tchs] of Object.entries(F))
    CLASS_ORDER.forEach((lbl, i) => {
      const t = tchs[i];
      const jp = CURR[sub]?.[i] ?? 0;
      if (t && (jp > 0 || sub === 'TIK')) out.push(A(sub, lbl, t, jp > 0 ? jp : 2));
    });
  // Jurnal: 1 JP, pinned to SABTU's last lesson slot
  const JUR_TEACHERS: Record<string, string> = {
    'VII': 'ES', 'VIII-A': 'MI', 'VIII-B': 'FD', 'IX': 'HU',
    'X-A': 'NI', 'X-B': 'FD', 'XI': 'IA', 'XII': 'AS',
  };
  for (const lbl of CLASS_ORDER)
    out.push({ ...A('JUR', lbl, JUR_TEACHERS[lbl], 1), pinnedSlots: [{ day: 'SABTU', slotIdx: -1 }] });
  return out;
}

// ---------- Seed schedule (from the Scheduler sheet) ----------

// subject label -> code for the schedule grid
const SCH: Record<string, Record<Day, string[]>> = {
  'VII': {
    SENIN: ['Aqidah', 'Aqidah', 'Aqidah', 'IPA', 'IPA', 'IPA'],
    SELASA: ['Penjasorkes', 'Penjasorkes', 'Khot', 'Bahasa Indonesia', 'Bahasa Indonesia', 'Bahasa Indonesia'],
    RABU: ['Bahasa Arab', 'Bahasa Arab', 'Fiqih', 'Fiqih', 'Fiqih', 'Shorof'],
    KAMIS: ['Siroh', 'Siroh', 'Shorof', 'Bahasa Inggris', 'Bahasa Inggris', 'Bahasa Inggris'],
    JUMAT: ['Bahasa Arab', 'Bahasa Arab', 'Matematika', 'Matematika'],
    SABTU: ['Adab & Akhlak', 'Adab & Akhlak', 'Matematika', 'Matematika', 'Jurnal'],
  },
  'VIII-A': {
    SENIN: ['Bahasa Indonesia', 'Bahasa Indonesia', 'Bahasa Indonesia', 'Siroh', 'Shorof', 'Shorof'],
    SELASA: ['Khot', 'Fiqih', 'Fiqih', 'Fiqih', 'Matematika', 'Matematika'],
    RABU: ['Penjasorkes', 'Penjasorkes', 'Adab & Akhlak', 'Adab & Akhlak', 'Nahwu', 'Nahwu'],
    KAMIS: ['Bahasa Inggris', 'Bahasa Inggris', 'Bahasa Inggris', 'IPA', 'IPA', 'IPA'],
    JUMAT: ['Matematika', 'Matematika', 'Bahasa Arab', 'Bahasa Arab'],
    SABTU: ['Aqidah', 'Aqidah', 'Bahasa Arab', 'Bahasa Arab', 'Jurnal'],
  },
  'VIII-B': {
    SENIN: ['Shorof', 'Shorof', 'Bahasa Indonesia', 'Bahasa Indonesia', 'Bahasa Indonesia', 'Khot'],
    SELASA: ['TIK', 'TIK', 'Adab & Akhlak', 'Adab & Akhlak', 'Nahwu', 'Nahwu'],
    RABU: ['Bahasa Inggris', 'Bahasa Inggris', 'Bahasa Inggris', 'Bahasa Arab', 'Bahasa Arab', 'Siroh'],
    KAMIS: ['Fiqih', 'Fiqih', 'Fiqih', 'IPA', 'IPA', 'IPA'],
    JUMAT: ['Matematika', 'Matematika', 'Aqidah', 'Aqidah'],
    SABTU: ['Bahasa Arab', 'Bahasa Arab', 'Matematika', 'Matematika', 'Jurnal'],
  },
  'IX': {
    SENIN: ['Penjasorkes', 'Penjasorkes', 'Khot', 'Bahasa Inggris', 'Bahasa Inggris', 'Bahasa Inggris'],
    SELASA: ['Bahasa Indonesia', 'Bahasa Indonesia', 'Bahasa Indonesia', 'Siroh', 'Bahasa Arab', 'Bahasa Arab'],
    RABU: ['Adab & Akhlak', 'Adab & Akhlak', 'Nahwu', 'Nahwu', 'Matematika', 'Matematika'],
    KAMIS: ['IPA', 'IPA', 'IPA', 'Fiqih', 'Fiqih', 'Fiqih'],
    JUMAT: ['Shorof', 'Shorof', 'Matematika', 'Matematika'],
    SABTU: ['Bahasa Arab', 'Bahasa Arab', 'Aqidah', 'Aqidah', 'Jurnal'],
  },
  'X-A': {
    SENIN: ['IKP', 'IKP', 'Hadits', 'Fiqih', 'Fiqih', 'Fiqih'],
    SELASA: ['Penjasorkes', 'Penjasorkes', 'Bahasa Arab', 'Bahasa Arab', 'Matematika', 'Matematika'],
    RABU: ['Bahasa Indonesia', 'Bahasa Indonesia', 'Bahasa Indonesia', 'Bahasa Inggris', 'Bahasa Inggris', 'Bahasa Inggris'],
    KAMIS: ['Shorof', 'Shorof', 'Bahasa Arab', 'Bahasa Arab', "Khot & Imla'", 'Hadits'],
    JUMAT: ['Aqidah', 'Aqidah', 'Adab & Akhlak', 'Adab & Akhlak'],
    SABTU: ['Matematika', 'Matematika', 'Nahwu', 'Nahwu', 'Jurnal'],
  },
  'X-B': {
    SENIN: ['Adab & Akhlak', 'Adab & Akhlak', 'Bahasa Arab', 'Bahasa Arab', 'Aqidah', 'Aqidah'],
    SELASA: ['TIK', 'TIK', 'Shorof', 'Bahasa Indonesia', 'Bahasa Indonesia', 'Bahasa Indonesia'],
    RABU: ['Hadits', 'Hadits', "Khot & Imla'", 'Bahasa Inggris', 'Bahasa Inggris', 'Bahasa Inggris'],
    KAMIS: ['IKP', 'IKP', 'Shorof', 'Fiqih', 'Fiqih', 'Fiqih'],
    JUMAT: ['Bahasa Arab', 'Bahasa Arab', 'Matematika', 'Matematika'],
    SABTU: ['Matematika', 'Matematika', 'Nahwu', 'Nahwu', 'Jurnal'],
  },
  'XI': {
    SENIN: ['Fiqih', 'Fiqih', 'Fiqih', 'Mustholah Hadits', 'Bahasa Arab', 'Bahasa Arab'],
    SELASA: ['IKP', 'IKP', 'Bahasa Inggris', 'Bahasa Inggris', 'Shorof', 'Shorof'],
    RABU: ['Penjasorkes', 'Penjasorkes', 'Aqidah', 'Aqidah', 'Bahasa Arab', 'Bahasa Arab'],
    KAMIS: ['Matematika', 'Matematika', 'Matematika', 'Adab Arabi', 'Adab Arabi', "Khot & Imla'"],
    JUMAT: ['Siroh', 'Siroh', 'Nahwu', 'Nahwu'],
    SABTU: ['Bahasa Indonesia', 'Bahasa Indonesia', 'Adab & Akhlak', 'Adab & Akhlak', 'Jurnal'],
  },
  'XII': {
    SENIN: ['Penjasorkes', 'Penjasorkes', 'Bahasa Arab', 'Bahasa Arab', 'Nahwu', 'Nahwu'],
    SELASA: ['Shorof', 'Shorof', 'Aqidah', 'Aqidah', 'Siroh', 'Siroh'],
    RABU: ['Bahasa Inggris', 'Bahasa Inggris', 'Bahasa Arab', 'Bahasa Arab', 'Mustholah Hadits', 'Mustholah Hadits'],
    KAMIS: ['Fiqih', 'Fiqih', 'Fiqih', 'Matematika', 'Matematika', 'Matematika'],
    JUMAT: ['IKP', 'IKP', 'Ushul Fiqih', 'Ushul Fiqih'],
    SABTU: ['Adab Arabi', 'Adab Arabi', 'Bahasa Indonesia', 'Bahasa Indonesia', 'Jurnal'],
  },
};

export function seedSchedule(sem: Semester, subjects: Subject[]): ScheduleCell[] {
  const { matchSubject } = require_alias();
  const idxs = lessonSlotIndexes(sem.time);
  const out: ScheduleCell[] = [];
  for (const [rmb, days] of Object.entries(SCH)) {
    for (const [day, names] of Object.entries(days) as [Day, string[]][]) {
      const slots = idxs[day as Day];
      names.forEach((name, i) => {
        const subj = matchSubject(subjects, name);
        const asg = sem.assignments.find(a => a.rombelId === rid(rmb) && a.subjectId === subj?.id);
        if (subj && asg && i < slots.length)
          out.push({ rombelId: rid(rmb), day, slotIdx: slots[i], subjectId: subj.id, teacherId: asg.teacherId });
      });
    }
  }
  return out;
}

// avoid circular import — tiny inline matcher
function require_alias() {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9& ]/g, ' ').replace(/\s+/g, ' ').trim();
  return {
    matchSubject: (subjects: Subject[], text: string) => {
      const n = norm(text);
      return subjects.find(s => norm(s.name) === n) || subjects.find(s => s.aliases.some(a => norm(a) === n));
    },
  };
}

// ---------- Whole-app seed ----------

export function seedSemester(): Semester {
  const sem: Semester = {
    id: 'sem_ganjil_2627',
    label: 'GANJIL 2026/2027',
    curriculum: seedCurriculum(),
    assignments: seedAssignments(),
    time: defaultTimeConfig(),
    schedule: [],
  };
  // resolve Jurnal pin: SABTU last lesson slot index
  const idxs = lessonSlotIndexes(sem.time);
  const last = idxs.SABTU[idxs.SABTU.length - 1];
  for (const a of sem.assignments)
    if (a.subjectId === 'sub_JUR') a.pinnedSlots = [{ day: 'SABTU', slotIdx: last }];
  sem.schedule = seedSchedule(sem, SEED_SUBJECTS);
  return sem;
}

export function seedAppData(): AppData {
  const rombels = SEED_ROMBELS.map(r => ({
    ...r,
    waliKelasId: SEED_TEACHERS.find(t => t.waliKelasOf === r.id)?.id,
  }));
  return {
    subjects: SEED_SUBJECTS,
    teachers: SEED_TEACHERS,
    rombels,
    branding: {
      lembagaSMP: "SMPIT IMAM SYAFI'I",
      lembagaTDP: 'TAKHASHUSH DINIYAH PUTRI',
      pesantren: 'PESANTREN KAMPUNG SANTRI',
      kota: 'Sumedang',
      kepsekSMP: 'Jumaidil Awal, M.Si.P.',
      kepsekTDP: 'Firman Firdaus, BA',
    },
    semesters: [seedSemester()],
  };
}
