import { Subject } from '../types';

const norm = (s: string): string =>
  s.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9& ]/g, ' ').replace(/\s+/g, ' ').trim();

/** Match a free-text subject name/code to a Subject, via code, name or aliases. */
export function matchSubject(subjects: Subject[], text: string): Subject | undefined {
  const n = norm(text);
  if (!n) return undefined;
  return (
    subjects.find(s => norm(s.name) === n) ||
    subjects.find(s => norm(s.code) === n) ||
    subjects.find(s => s.aliases.some(a => norm(a) === n))
  );
}

/** Same for teacher names/codes. */
export function matchName<T extends { name: string; code?: string; aliases?: string[] }>(
  items: T[], text: string): T | undefined {
  const n = norm(text);
  if (!n) return undefined;
  return (
    items.find(t => norm(t.name) === n) ||
    items.find(t => t.code && norm(t.code) === n) ||
    items.find(t => t.aliases?.some(a => norm(a) === n))
  );
}

/** Display name used on printables (uppercase like the Excel layouts). */
export const printName = (s: Subject): string => s.name.toUpperCase();

/** Short display name: first alias when present, else the full name (uppercased). */
export const printAlias = (s: Subject): string => (s.aliases[0] ?? s.name).toUpperCase();

/** Nominal caps: initial of each word capitalized (apostrophes don't split words). */
export const titleCase = (s: string): string =>
  s.toLowerCase().replace(/(^|[\s-])(\w)/g, (_, p, c) => p + c.toUpperCase());
