import { Day, DayOverride, DAYS, Slot, SlotKind, TimeConfig } from '../types';

export const defaultTimeConfig = (): TimeConfig => ({
  dayStart: '07:00',
  jpMinutes: 35,
  tahfizhSlots: 2,
  tahfizhMinutes: 30,
  tahfizhAfterLesson: 0,
  lessonSlots: 6,
  breaks: [{ afterLesson: 2, minutes: 25, label: 'JELAJAH' }],
  dayOverrides: {
    JUMAT: { lessonSlots: 4, endLabel: "JUMU'AH" },
    SABTU: { lessonSlots: 5 },
  },
});

const toMin = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const toHHMM = (mins: number): string =>
  `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

/**
 * Materialize one day's ordered slots from a TimeConfig.
 * Sequence: tahfizh block (position = tahfizhAfterLesson, default before all
 * lessons), lesson slots, breaks inserted `afterLesson` N, optional endLabel
 * trailing break. Jam numbers assigned to tahfizh+lesson in order.
 */
export function materializeDay(tc: TimeConfig, day: Day): Slot[] {
  const o: DayOverride = tc.dayOverrides[day] ?? {};
  const lessonSlots = o.lessonSlots ?? tc.lessonSlots;
  const tahfizhSlots = o.tahfizhSlots ?? tc.tahfizhSlots;
  const tahfizhPos = o.tahfizhAfterLesson ?? tc.tahfizhAfterLesson;
  const breaks = o.breaks ?? tc.breaks;

  type Part = { kind: SlotKind; count: number; minutes: number; label?: string };
  // Build a stream of parts positioned in the lesson stream.
  const parts: { pos: number; part: Part }[] = [];
  if (tahfizhSlots > 0)
    parts.push({ pos: tahfizhPos, part: { kind: 'tahfizh', count: tahfizhSlots, minutes: tc.tahfizhMinutes, label: "TAHFIZH AL-QUR'AN" } });
  for (const b of breaks)
    parts.push({ pos: b.afterLesson, part: { kind: 'break', count: 1, minutes: b.minutes, label: b.label } });
  if (o.endLabel)
    parts.push({ pos: lessonSlots, part: { kind: 'break', count: 1, minutes: 0, label: o.endLabel } });
  parts.sort((a, b) => a.pos - b.pos || (a.part.kind === 'tahfizh' ? -1 : 1));

  const out: Slot[] = [];
  let jam = 0;
  let cursor = toMin(tc.dayStart);
  let lessonSeen = 0;
  let pi = 0;

  const emit = (kind: SlotKind, minutes: number, label?: string, schedulable = false) => {
    const start = toHHMM(cursor);
    cursor += minutes;
    out.push({
      kind,
      jam: kind === 'break' ? undefined : ++jam,
      start,
      end: toHHMM(cursor),
      label,
      schedulable,
    });
  };

  while (lessonSeen < lessonSlots || pi < parts.length) {
    if (pi < parts.length && parts[pi].pos <= lessonSeen) {
      const p = parts[pi++];
      for (let i = 0; i < p.part.count; i++) emit(p.part.kind, p.part.minutes, p.part.label);
    } else {
      emit('lesson', tc.jpMinutes, undefined, true);
      lessonSeen++;
    }
  }
  return out;
}

/** Full week: day -> slots. */
export function materializeWeek(tc: TimeConfig): Record<Day, Slot[]> {
  const w = {} as Record<Day, Slot[]>;
  for (const d of DAYS) w[d] = materializeDay(tc, d);
  return w;
}

/** Weekly schedulable (lesson) slot count. */
export function weeklyLessonSlots(tc: TimeConfig): number {
  return DAYS.reduce((n, d) => n + materializeDay(tc, d).filter(s => s.schedulable).length, 0);
}

/** Indexes of schedulable lesson slots per day (for solver/grid). */
export function lessonSlotIndexes(tc: TimeConfig): Record<Day, number[]> {
  const w = materializeWeek(tc);
  const out = {} as Record<Day, number[]>;
  for (const d of DAYS)
    out[d] = w[d].map((s, i) => ({ s, i })).filter(x => x.s.schedulable).map(x => x.i);
  return out;
}

/** Max jam number shown on printables (drives row count). */
export function maxJam(tc: TimeConfig): number {
  let m = 0;
  for (const d of DAYS)
    for (const s of materializeDay(tc, d)) if (s.jam) m = Math.max(m, s.jam);
  return m;
}
