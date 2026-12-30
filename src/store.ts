import { useMemo } from 'react';
import { create } from 'zustand';
import { AppData, Branding, Rombel, Semester, Subject, Teacher } from './types';
import { loadState, saveStateDebounced } from './db';
import { seedAppData } from './seed';
import { reconcileAssignments } from './lib/curriculum';

/** Heal assignment↔curriculum drift for one semester (snapshot-aware subjects). */
function healSemester(d: AppData, s: Semester): boolean {
  const r = reconcileAssignments(s, s.snapshot?.subjects ?? d.subjects);
  return r.removed > 0 || r.resynced > 0;
}

export type ViewName =
  | 'dashboard' | 'master' | 'struktur' | 'formasi' | 'beban'
  | 'pengampu' | 'scheduler' | 'print' | 'settings';

interface Store {
  data: AppData | null;
  view: ViewName;
  activeSemesterId: string | null;
  init: () => Promise<void>;
  setView: (v: ViewName) => void;
  setActiveSemester: (id: string | null) => void;
  update: (fn: (d: AppData) => void) => void;
  updateSemester: (fn: (s: Semester) => void) => void;
  exportJSON: () => string;
  importJSON: (text: string) => string | null;
  resetAll: () => Promise<void>;
}

export const useStore = create<Store>((set, get) => ({
  data: null,
  view: 'dashboard',
  activeSemesterId: null,

  init: async () => {
    const data = await loadState();
    let healed = false;
    for (const s of data.semesters) healed = healSemester(data, s) || healed;
    set({ data, activeSemesterId: data.semesters[0]?.id ?? null });
    if (healed) saveStateDebounced(data);
  },

  setView: view => set({ view }),
  setActiveSemester: activeSemesterId => {
    const d = get().data;
    const s = d?.semesters.find(x => x.id === activeSemesterId);
    if (d && s && healSemester(d, s)) {
      set({ data: structuredClone(d) });
      saveStateDebounced(d);
    }
    set({ activeSemesterId });
  },

  update: fn => {
    const d = structuredClone(get().data!);
    fn(d);
    set({ data: d });
    saveStateDebounced(d);
  },

  updateSemester: fn => {
    get().update(d => {
      const s = d.semesters.find(x => x.id === get().activeSemesterId);
      if (s) fn(s);
    });
  },

  exportJSON: () => JSON.stringify(get().data, null, 2),

  importJSON: text => {
    try {
      const parsed = JSON.parse(text) as AppData;
      if (!parsed.subjects || !parsed.semesters) return 'Format tidak dikenal';
      set({ data: parsed, activeSemesterId: parsed.semesters[0]?.id ?? null });
      saveStateDebounced(parsed, 0);
      return null;
    } catch (e) {
      return String(e);
    }
  },

  resetAll: async () => {
    const d = seedAppData();
    set({ data: d, activeSemesterId: d.semesters[0]?.id ?? null });
    saveStateDebounced(d, 0);
  },
}));

export const useSemester = (): Semester | undefined =>
  useStore(s => s.data?.semesters.find(x => x.id === s.activeSemesterId));

export interface EffectiveMasters {
  subjects: Subject[];
  teachers: Teacher[];
  rombels: Rombel[];
  branding: Branding;
  frozen: boolean;
  takenAt?: string;
}

/** Masters effective for the active semester — its frozen snapshot if present, else live data. */
export function useMasters(): EffectiveMasters | null {
  const data = useStore(s => s.data);
  const snapshot = useStore(s =>
    s.data?.semesters.find(x => x.id === s.activeSemesterId)?.snapshot);
  return useMemo(() => {
    if (!data) return null;
    if (snapshot) return { ...snapshot, frozen: true, takenAt: snapshot.takenAt };
    return {
      subjects: data.subjects, teachers: data.teachers,
      rombels: data.rombels, branding: data.branding, frozen: false,
    };
  }, [data, snapshot]);
}
