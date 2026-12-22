import Dexie, { Table } from 'dexie';
import { AppData } from './types';
import { seedAppData } from './seed';

class SchedDB extends Dexie {
  kv!: Table<{ key: string; value: unknown }, string>;
  constructor() {
    super('ks-sched');
    this.version(1).stores({ kv: 'key' });
  }
}

export const db = new SchedDB();

export async function loadState(): Promise<AppData> {
  const row = await db.kv.get('appData');
  if (row?.value) return row.value as AppData;
  const seeded = seedAppData();
  await db.kv.put({ key: 'appData', value: seeded });
  return seeded;
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
export function saveStateDebounced(data: AppData, ms = 400) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => db.kv.put({ key: 'appData', value: data }), ms);
}
