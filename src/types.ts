export type ID = string;

export type Day = 'SENIN' | 'SELASA' | 'RABU' | 'KAMIS' | 'JUMAT' | 'SABTU';
export const DAYS: Day[] = ['SENIN', 'SELASA', 'RABU', 'KAMIS', 'JUMAT', 'SABTU'];

export interface Subject {
  id: ID;
  code: string;
  name: string;
  aliases: string[];
  nameAr?: string;
  category: 'syari-arab' | 'tahfidz' | 'umum' | 'extra';
  preferredBlock: number;
  jointOk?: boolean;    // teacher may run a combined session across rombels (e.g. Penjas, TIK)
  jointPairs?: ID[][];  // designated rombel groups for soft co-placement (e.g. TIK: [[VIII-B, X-B]])
  splittable?: boolean; // default true; false → single [jp] block regardless of preferredBlock
  minBlock?: number;    // default 1; split remainders < minBlock merge into the last block
  allowedDays?: Day[];  // empty/undefined = all days
  allowedJams?: number[]; // jam numbers 1-8; empty = all
  variantOf?: ID;    // display variant of a parent subject (e.g. IKP-PKM → IKP); no own curriculum row
}

export interface Teacher {
  id: ID;
  code: string;
  name: string;
  type: 'ustadz' | 'ustadzah' | 'team';
  waliKelasOf?: ID;
  duties: { tahfizh?: string; lughoh?: string };
  active: boolean;
}

export interface Rombel {
  id: ID;
  label: string;
  jenjang: 'SMP' | 'TDP';
  tingkat: string;
  waliKelasId?: ID;
  order: number;
}

export interface BreakSpec {
  afterLesson: number;
  minutes: number;
  label: string;
}

export interface DayOverride {
  lessonSlots?: number;
  tahfizhSlots?: number;
  tahfizhAfterLesson?: number;
  endLabel?: string;
  breaks?: BreakSpec[];
}

export interface TimeConfig {
  dayStart: string;
  jpMinutes: number;
  tahfizhSlots: number;
  tahfizhMinutes: number;
  tahfizhAfterLesson: number; // 0 = before all lessons (jam 1–2)
  lessonSlots: number;
  breaks: BreakSpec[];
  dayOverrides: Partial<Record<Day, DayOverride>>;
}

export type SlotKind = 'tahfizh' | 'lesson' | 'break';
export interface Slot {
  kind: SlotKind;
  jam?: number;
  start: string;
  end: string;
  label?: string;
  schedulable: boolean;
}

export interface Assignment {
  subjectId: ID;
  rombelId: ID;
  teacherId: ID;
  jp: number;
  pinnedSlots?: { day: Day; slotIdx: number }[];
  variants?: { subjectId: ID; n: number }[]; // n of this JP display under a variant name (e.g. 2 of 4 IKP → IKP-PKM)
}

export interface ScheduleCell {
  rombelId: ID;
  day: Day;
  slotIdx: number;
  subjectId: ID;
  teacherId: ID;
  locked?: boolean;
  joint?: string; // joint-group id when placed as part of a designated pair (immovable in repair)
  variantId?: ID; // renders as this variant subject; quota/clashes still keyed on subjectId
}

export interface MasterSnapshot {
  takenAt: string; // ISO
  subjects: Subject[];
  teachers: Teacher[];
  rombels: Rombel[];
  branding: Branding;
}

export interface ArchivedDoc {
  kind: 'struktur' | 'kelas' | 'asatidzah' | 'rekap';
  title: string;
  html: string; // outerHTML of one .doc element (images already data-URL inlined)
}

export interface ArchiveEntry {
  id: ID;
  label: string;
  createdAt: string;
  note?: string;
  docs: ArchivedDoc[];
  state: string; // JSON bundle: {format, exportedAt, semester, snapshot}
}

export interface Semester {
  id: ID;
  label: string;
  curriculum: Record<ID, Record<ID, number>>; // subjectId -> rombelId -> JP
  assignments: Assignment[];
  time: TimeConfig;
  schedule: ScheduleCell[];
  snapshot?: MasterSnapshot;    // frozen masters for this semester's views/docs
  archives?: ArchiveEntry[];
}

export interface Branding {
  lembagaSMP: string;
  lembagaTDP: string;
  pesantren: string;
  kota: string;
  kepsekSMP: string;
  kepsekTDP: string;
}

export interface AppData {
  subjects: Subject[];
  teachers: Teacher[];
  rombels: Rombel[];
  branding: Branding;
  semesters: Semester[];
}

export const uid = (): ID =>
  Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
