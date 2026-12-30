# Kampung Santri Scheduler — PWA Megaplan

**Summary:** An offline-first React PWA that replaces the two-workbook Excel pipeline (Struktur Kurikulum → Formasi → Pengampu → Scheduler → printables) for building the SMP–TDP semester timetable, with a configurable day template (customizable Tahfidz/break slots), an auto-generate-then-tweak scheduling engine, and print-ready output matching the existing Jadwal layouts.

---

## 1. Verified facts from the source files

### 1.1 `Struktur Kurikulum ... SAMPLE.xlsx` (curriculum + assignment workbook)

| Sheet | Contents |
|---|---|
| `Struktur 44 JP General` | 20 subjects × grade levels VII–XII × Ganjil/Genap → JP/week. Every level totals 44 JP. |
| `Struktur 44 JP Jenjang` | Same matrix but split per **rombel**: VII, VIII, VIII-B, IX, X, X-B, XI, XII. JP values differ slightly per rombel (e.g. Adab & Akhlaq = 2 for VIII-A but 1 for VIII-B Genap). |
| `Struktur 44 JP SMP` / `TDP` | Curriculum scoped to each jenjang + % breakdown (Syar'i & B. Arab 27.27%, Tahfidz 38.64%, Umum 34.09%). |
| `Kode` | Master codes: 19 teachers (9 Ustadz, 10 Ustadzah) + `Tim Tahfidz` + 26 subject codes incl. extras not in the 20-subject curriculum (Jurnal, TIK, Tajwid, Konsultasi, IKP-PKM, Ushul Tafsir, Khithobah). Note: "Ushul Tafsir" reuses code `SRF` (duplicate with Shorof). |
| `Formasi 2627 Ganjil` | The 2-D matrix: subject rows × 8 rombel column-pairs (Guru \| JP). **JP cells are formulas** pulling from `Struktur 44 JP Jenjang`; Guru cells are hand-entered teacher names (or `0` / `Tim Tahfidz`). |
| `Beban Guru 2627 Ganjil` | Formula-driven: subjects × teacher-code grid of JP sums + teacher totals, wali-kelas list, `JP per rombel = 26`(?), `Total rombel = 9`(?), `Total JP = 234`. Several `#REF!` cells — the app recomputes this cleanly instead of importing it. |
| `Distribusi Beban` | Derived text matrix: per (subject × teacher) → class list string `"7. 8-A. 8-B. ..."`. |
| `Guru Mapel` | Per-teacher portfolio: mapel list, kelas list, JP, **JJM** (total JP), Wali Kelas, Tahfizh duty, Lughoh duty, **Bobot** = `40 + 2×(wali kelas) + 5×(count of extra duties)`. |

### 1.2 `Jadwal Pelajaran ... SAMPLE.xlsb` (schedule + printables workbook)

| Sheet | Contents |
|---|---|
| `Kode` | Same code table + more subject codes (Konsultasi, IKP-PKM, Ushul Tafsir, Khithobah). |
| `Pengampu` | The vertical list, grouped by class: `No. \| Kelas \| Mapel \| Nama`. 8 classes: VII, VIIIA, VIIIB, IX, XA, XB, XI, XII. Uses **short subject names** (IPA, Penjasorkes, Khot, Khot & Imla', IKP, Adab & Akhlak) vs the long names in Formasi. Contains entries Formasi lacks: **Jurnal** (2 JP, every class, scheduled Sabtu jam 7–8) and **TIK** for VIII-B/X-B (which have no Penjasorkes). No Tahfidz rows. |
| `Scheduler` | The working grid: one row per class + a paired `Asatidz <kelas>` row of teacher names; columns = `Hari jam` → Senin 3–8, Selasa 3–8, Rabu 3–8, Kamis 3–8, **Jum'at 3–7** (jam 8 never used), Sabtu 3–8. Jam 1–2 absent = Tahfidz. Right side = check columns: per-teacher JP tallies and per-subject-per-class tallies + a separate Jurnal tally. `*` marks the Friday break cell. |
| `Jadwal SMP` / `Jadwal TDP` | Printable class timetable: school header (SMPIT IMAM SYAFI'I / TAKHASHUSH DINIYAH PUTRI), semester line, KELAS + WALI KELAS, grid of jam 1–8 × Senin–Sabtu with time labels and a `JELAJAH` break row between jam 4–5, per-subject JP recap side table, signature block (`Sumedang, <date>` / Kepala SMPIT = *Jumaidil Awal, M.Si.P.* / Kepala TDP = *Firman Firdaus, BA*). |
| `Jadwal Asatidzah` | Per-teacher printable timetable, same frame, signed by both Kepala. |
| `Pra-Rekap` | Last year's master recap (GANJIL 24/25) — different class set & times. **Reference only, out of scope.** |
| `Rekap` | Whole-school master grid: per day, columns = each class + its USTADZ(AH), rows = the 6 lesson slots. Current-year version (GANJIL 26/27). |
| `Jadwal Cek Asrama` | Dorm-inspection roster (old semester artifact). Out of scope, note as future extra. |
| `Linimasa Muqorror Tahunan` | Book-completion timeline per subject/class. Out of scope. |

### 1.3 Time structure (current year)

| Jam | Pukul | Note |
|---|---|---|
| 1 | 07:00–07:30 | TAHFIZH AL-QUR'AN *(to become customizable)* |
| 2 | 07:30–08:00 | TAHFIZH AL-QUR'AN *(to become customizable)* |
| 3 | 08:00–08:35 | lesson |
| 4 | 08:35–09:10 | lesson |
| – | 09:10–09:35 | JELAJAH (break) |
| 5 | 09:35–10:10 | lesson |
| 6 | 10:10–10:45 | lesson |
| 7 | 10:45–11:20 | lesson — **Jum'at: ends here** (Jumu'ah break, `*` marker) |
| 8 | 11:20–11:55 | lesson — **not on Jum'at** |

Days: Senin–Sabtu (6 days). Weekly lesson slots per class = 6×5 + 4 = **34** = 32 curriculum JP + 2 Jurnal. Tahfidz = 12 JP (2×6 days) on top → 44 total in Struktur.

### 1.4 Observed scheduling conventions (solver heuristics)

- A subject's weekly JP is placed in **contiguous blocks**, usually of 2 (e.g. B. Arab 4 = 2+2, Mat 4 = 2+2, IPA 3 = 3×1 block); blocks for the same subject land on **different days**.
- **Jurnal** is a fixed extra: Sabtu jam 7–8, every class.
- B-classes (VIII-B, X-B) take **TIK** instead of Penjasorkes.
- One teacher teaches a given subject to a class the whole year; clashes across classes are the real constraint.

---

## 2. Decisions (confirmed with user)

- **Scope:** full pipeline — Struktur → Formasi/Pengampu → scheduling → printables, all in-app.
- **Scheduling:** auto-generate (constraint solver) first, then manual drag/edit with live validation.
- **Stack:** Vite + React + TypeScript PWA.
- **I/O:** one-time Excel/paste import to seed data; printables via print-ready HTML → browser print/PDF; JSON export/import for backup. No .xlsx write-back.
- **Tahfidz (user addition):** placement must be **customizable**, not hardcoded to jam 1–2 — generalized to editable day templates.

---

## 3. Domain model (TypeScript)

```ts
type ID = string; // nanoid

interface Subject {
  id: ID; code: string;            // 'ARB', 'PJK'… codes needn't be unique (SRF collision exists)
  name: string;                    // canonical long name: 'Bahasa Arab'
  aliases: string[];               // ['B. Arab'], Pengampu-style short names
  nameAr?: string;                 // optional Arabic (اللغة العربية) — Scheduler had columns for these
  isExtra?: boolean;               // Jurnal, TIK, Konsultasi… outside the 44-JP matrix
  category?: 'syari-arab'|'tahfidz'|'umum'|'extra'; // feeds % breakdown
  preferredBlock?: number;         // default block length (usually 2)
}

interface Teacher {
  id: ID; code: string; name: string;        // 'Ust. Muhammad Rofiq'
  type: 'ustadz'|'ustadzah'|'team';          // 'team' = Tim Tahfidz (clash-exempt, expandable)
  waliKelasOf?: ID;                          // class id
  duties: { tahfizh?: string; lughoh?: string }; // 'SMP-TDP', 'VII'…
  active: boolean;
}

interface Rombel {                             // 8 in sample
  id: ID; label: string;                     // 'VII', 'VIII-A', 'X-B'
  jenjang: 'SMP'|'TDP';                      // VII–IX vs X–XII
  tingkat: string;                           // 'VII'…'XII' for curriculum lookup
  waliKelasId?: ID;
}

// Configurable week/day template — replaces the hardcoded jam 1–2 Tahfidz
interface SlotTemplate {
  id: ID; label: string;                     // 'TAHFIZH AL-QUR\'AN' | 'JELAJAH' | 'JUMU\'AH' | lesson
  kind: 'lesson'|'tahfizh'|'break'|'custom';
  start: string; end: string;                // '07:00','07:30'
  subjectId?: ID;                            // for tahfizh/custom kinds bound to a subject
  schedulable: boolean;                      // solver may fill lesson slots only
}
interface DayTemplate { day: 'SENIN'|'SELASA'|'RABU'|'KAMIS'|'JUMAT'|'SABTU';
                        slots: SlotTemplate[]; }   // ordered; numbers (jam ke-) auto-derived
interface WeekTemplate { days: DayTemplate[]; }

interface Semester {
  id: ID; label: string;                     // 'GANJIL 2026/2027'
  curriculum: Record<ID /*subjectId*/, Record<ID /*rombelId*/, number>>; // JP map
  assignments: Assignment[];                 // Formasi
  extras: Assignment[];                      // Jurnal/TIK etc. not in curriculum
  weekTemplate: WeekTemplate;
  schedule: ScheduleCell[];                  // solver + manual result
}

interface Assignment { subjectId: ID; rombelId: ID; teacherId: ID; jp: number; }

interface ScheduleCell {
  rombelId: ID; day: number; slotIdx: number;
  subjectId: ID; teacherId: ID; locked?: boolean;   // locked = pinned by user/template
}

interface Branding {                            // for printables
  lembagaSMP: string; lembagaTDP: string;      // 'SMPIT IMAM SYAFI\'I' / 'TAKHASHUSH DINIYAH PUTRI'
  pesantren: string; kota: string;             // 'Sumedang'
  kepsekSMP: string; kepsekTDP: string;        // names+degrees for signature blocks
}
```

Derived (computed, never stored): Beban Guru matrix, Distribusi Beban, Guru Mapel/JJM/Bobot, per-class subject tallies, per-teacher clash map, remaining-quota counters.

---

## 4. Architecture

```
D:\Web\sched\
  index.html  package.json  vite.config.ts  tsconfig.json
  public/  manifest.webmanifest (via vite-plugin-pwa)  icons/
  src/
    main.tsx  App.tsx  theme.css
    types.ts                    // domain model above
    db.ts                       // Dexie (IndexedDB) — single 'app' table keyed by semester id
    store.ts                    // Zustand; every mutation → debounced Dexie write (autosave)
    seed.ts                     // builds seed Semester from parsed workbooks
    lib/
      aliases.ts                // subject-name normalization (long↔short↔code↔Arabic)
      curriculum.ts             // tally/derive helpers, Beban/Distribusi/GuruMapel selectors
      template.ts               // default week template factory (mirrors current layout)
      scheduleChecks.ts         // validation: quotas, clashes, template occupancy
      solver.ts                 // pure TS solver core (testable, no DOM)
      solver.worker.ts          // Web Worker wrapper
      excel.ts                  // SheetJS readers for .xlsx + .xlsb
      pasteparse.ts             // TSV paste → cells
    views/
      Dashboard.tsx             // semester list, new-from-import, status cards
      MasterData.tsx            // Subjects / Teachers / Rombel / Kode editors
      Struktur.tsx              // curriculum matrix editor + approval-export view
      Formasi.tsx               // 2-D assignment grid (subject × rombel, Guru pickers)
      Beban.tsx                 // Beban Guru + Distribusi + Guru Mapel readouts
      Pengampu.tsx              // generated vertical list per class; sync + manual extras
      Scheduler.tsx             // the grid: day×slot, per-class tabs, drag/drop, counters
      Print.tsx                 // printable Jadwal Kelas / Asatidzah / Rekap via @media print
      Settings.tsx              // branding, week-template editor, JSON import/export
```

**Libraries:** `react react-dom zustand dexie xlsx (SheetJS) vite-plugin-pwa typescript vite`. Optional small DnD: native HTML5 drag events (no lib needed). No router lib needed — tab state in Zustand is enough, but `react-router-dom` is acceptable if preferred.

**PWA:** `vite-plugin-pwa` generateSW, `registerType:'autoUpdate'`, precache app shell; IndexedDB holds all data → fully offline after first load.

**Solver (Web Worker, pure TS core):**
1. Expand each `Assignment` into blocks: split `jp` into chunks of `preferredBlock` (greedy 2s, remainder merges or singles — e.g. 4→[2,2], 3→[3] or [2,1] variants tried).
2. Fixed cells first: template-reserved kinds (tahfizh/custom/break), Jurnal pins, user-locked cells.
3. CSP: for each class place blocks into open `schedulable` slots — randomized order + forward checking + limited backtracking; hard constraints = no teacher double-booked in same (day,slot) across classes, exact JP quotas; then **min-conflicts local search** to reduce soft violations.
4. Soft costs: same-subject blocks on same day, teacher >N JP/day, non-preferred block splits, Jurnal not on Sabtu.
5. Run several seeds, keep lowest-cost solution; report residual violations so the UI can flag them.
6. Manual edits re-run validation live; a "resolve clashes" button re-solves only unlocked cells.

**Import paths:**
- `excel.ts`: SheetJS `read()` handles both `.xlsx` (Struktur) and `.xlsb` (Jadwal) — parse `Kode`, `Struktur 44 JP Jenjang` (JP per rombel), `Formasi` (teacher names → match via alias table), `Pengampu` (validate/normalize), `Scheduler` (existing timetable → prefill locked cells optionally).
- `pasteparse.ts`: fallback paste grid for Formasi/Pengampu.
- Aliases table ships seeded from observed pairs (`Ilmu Pengetahuan Alam↔IPA`, `Pendidikan Jasmani…↔Penjasorkes`, `Khot / Imla↔Khot/Khot & Imla'`, `Ilmu Kependidikan↔IKP`, `Adab & Akhlaq↔Adab & Akhlak`, `Tahfidz↔Tahfizh/Tim Tahfidz`) and is user-editable.

---

## 5. Screens & flows

1. **Dashboard** — create semester (blank / clone previous / import workbooks), open, export/import JSON.
2. **Master Data** — subjects (with aliases, Arabic name, category, preferred block), teachers (code, type, wali kelas, duties → live Bobot), rombels, week-template editor.
3. **Struktur** — JP matrix editor (subject × rombel, Ganjil), live column totals vs 44 target, % breakdown bars; "Export for approval" renders a clean printable/PDF of the structure for the boss.
4. **Formasi** — 2-D grid like the Excel sheet: subject rows × rombel Guru|JP pairs; teacher dropdowns; per-teacher JP tallies (Beban), Distribusi, and Guru Mapel tabs beside it.
5. **Pengampu** — auto-built vertical list (class → mapel → nama), matching the xlsb layout incl. row numbering; "sync from Formasi" with a diff preview; manual rows for Jurnal/TIK; sets each assignment's `jp` from curriculum or manual override.
6. **Scheduler** — per-class tab or all-class matrix; columns = template slots; Tahfidz/break rows shown but locked; Generate → progress → fill; drag block between compatible slots (same teacher free), click to reassign; side panel = remaining JP quotas + violation list (teacher clash ⚠, quota mismatch).
7. **Print** — three document types on demand:
   - *Jadwal Kelas* (SMP & TDP variants): header, KELAS/WALI KELAS, grid incl. jam numbers, pukul, JELAJAH/Jumu'ah rows, subject in CAPS + teacher sub-row, JP side recap, signature block.
   - *Jadwal Asatidzah*: per-teacher grid, cell = `MAPEL — KELAS`.
   - *Rekap*: per-day stacked master grid (time rows × class/teacher column pairs).
   Print CSS: A4 landscape, page-break per document, `@page` margins; user saves PDF via browser.
8. **Settings** — branding/signatories, alias table, week template, JSON backup/restore, reset.

---

## 6. Validation rules (live, visible)

- Rombel JP totals = template's schedulable count (currently 32+2 extras vs 34 slots).
- Scheduled subject count per class = assignment JP (Scheduler's check columns, replicated).
- Teacher clash: same (day, slot) in two classes → hard error.
- Teacher weekly JP vs assigned; optional daily max warning.
- Template kinds must be satisfied: #tahfizh slots × consistency vs Tahfidz JP (12); mismatches flagged, not fatal.
- Duplicate subject codes warn but don't block.

---

## 7. Milestones

1. **Scaffold**: Vite+React+TS+PWA, Dexie store, types, seed data (hand-entered from this analysis), empty views shell.
2. **Master data + Struktur** views with totals/percent breakdown.
3. **Formasi + Beban/Distribusi/GuruMapel** derivations.
4. **Pengampu** generator + diff sync + manual extras.
5. **Week-template editor** (customizable Tahfidz/breaks) + Scheduler grid UI with validation counters.
6. **Solver worker** (generate, re-solve unlocked) + clash/quota reporting.
7. **Printables** (Kelas SMP/TDP, Asatidzah, Rekap) with branding settings.
8. **Excel import** (xlsx + xlsb) + paste fallback; polish, icons, offline check; docs/README.

Each milestone ships runnable; verify against the SAMPLE data (e.g. reproduce 34 slots, 32+2 split, Rekap shape).

---

## 8. Acceptance criteria

- App installs & works fully offline; data survives reload (IndexedDB); JSON round-trip lossless.
- Importing the two SAMPLE files reproduces: 8 rombels, 20+ subjects, 19 teachers + Tim Tahfidz, Formasi assignments, and the Pengampu list (incl. Jurnal/TIK extras).
- Week template defaults match today's layout; user can move Tahfidz to different jam/day and printables follow.
- Generate produces a clash-free (or explicitly-flagged) timetable meeting all JP quotas; manual edits validate live.
- Print views mirror the Excel layouts closely enough to replace them (headers, times, breaks, recaps, signatures) and print clean to A4 PDF.

## 9. Risks / notes

- **SAMPLE inconsistencies** (e.g. wali kelas VII = ES in Guru Mapel vs NA in Beban; XI Penjasorkes IA vs FL in Formasi): treat sample as illustrative, not gospel — master data editable, import tolerant.
- **Solver quality**: a hard CSP can fail on tight data → always return best-effort + violation list; manual finish is the intended fallback.
- **Duplicate code `SRF`** and fuzzy names → key everything by internal ID, never by code/name; aliases only at import/display boundaries.
- **Jadwal Cek Asrama / Linimasa / Pra-Rekap**: out of scope for v1; data model leaves room (custom printable templates later).
- **`.xlsb` import**: SheetJS community edition reads xlsb values; if fidelity issues arise, fall back to paste import (documented).

---

## Amendment (implementation findings, post-build)

- **`Subject.jointOk` (kelas gabungan)**: the sample schedule deliberately double-books one teacher+subject across two rombels at the same slot (Penjas VII+X-A & IX+XII; TIK VIII-B+X-B). Modeled as a per-subject flag — occupancy and clash detection treat same-subject same-teacher overlap as legal joint sessions only for flagged subjects. Default-off; toggled in Data Master; seeded ON for PJK & TIK.
- **Solver (verified vs real data)**: rombel-occupancy is a hard constraint; evict-and-swap repair (depth ≤2, iterate-until-stable) seats leftovers; pinned placements are idempotent across re-runs. On the real dataset: 263/264 cells, 0 clashes — the single unplaced is X-B Jurnal (FD is pinned to both VIII-B & X-B Jurnal at Sabtu last slot — genuinely impossible, flagged rather than worked around).
- **Paste fallback**: TSV paste box on the Semester view feeds the same parseJenjang/parseFormasi parsers.
- Status: all 8 milestones implemented & verified; `npm run build` clean, PWA precache + PNG icons generated.

## Amendment 2 — Archival feature (approved & implemented)

- **`Semester.snapshot?: MasterSnapshot`** freezes subjects/teachers/rombels/branding per semester. Stamped automatically on first archive ("Bekukan" also available manually; "Perbarui beku" re-stamps; "Cairkan" restores live masters). `useMasters()` in `src/store.ts` resolves snapshot-first so all views render frozen docs while personnel/config keeps evolving.
- **`Semester.archives?: ArchiveEntry[]`** — manual per-milestone captures ("📦 Arsipkan" on Struktur & Cetak Jadwal). Each entry stores the rendered `.doc` outerHTML (images inlined as data URLs) + a `ks-semester-bundle` JSON of the semester state (nested `archives` stripped to avoid exponential growth).
- **Exports** leave the app: standalone `.html` (own `DOC_CSS` stylesheet, opens/prints offline with logos) and `.json` bundle (re-importable via "Impor arsip" → new frozen semester).
- **Dashboard "Arsip Semester" card**: entry list (Lihat/Unduh .html/Unduh .json/Hapus + editable note), freeze controls, archive count column; delete warns when archives exist and re-selects active semester; duplicate strips `archives` + `snapshot`.

## Megaplan — Generate priority & constraint upgrades (implemented)

Audit of `solve()` in `src/lib/solver.ts` and the Generate pipeline, plus the three new constraint features requested.

### A. Preflight check ("priority check")

Run a `preflight(sem, subjects, teachers, rombels)` pass when ⚡ Generate is clicked — before the worker starts — and surface results in the existing "Kuota & validasi" panel. Hard errors block the run (button shows "N isu — perbaiki dulu"), warnings ask to confirm.

Checks:
- **Quota fit**: Σ jp per rombel ≤ weekly lesson slots (already in `validate()`).
- **Unsplittable feasibility**: `splittable=false` subject with jp > max contiguous lesson slots in any day → impossible.
- **Pin feasibility**: pinned slot not schedulable; same teacher pinned twice at the same slot (the X-B Jurnal case); pin violating a subject's day/jam window → warn.
- **Joint-pair consistency**: for every `jointPairs` group — all members have an assignment for that subject, same jp, same teacher (or at least compatible); unpaired/mismatched assignments flagged.
- **Split feasibility**: e.g. subject with `minBlock=2` and odd jp → last block will be a merged oversized block (warn, e.g. ARB 5 JP → [2,3]).
- **Window feasibility**: Σ jp of a restricted subject > schedulable slots inside its allowed day/jam window → error.

### B. Splittability control

Problem: `splitBlocks(jp, pref)` always chunks jp by `preferredBlock` — a 3-JP subject always becomes [2,1] (can't forbid), and a 2-JP subject with `preferredBlock=2` always becomes [2] (can't split into 1+1).

Model (per `Subject`, editable in Data Master):
- `splittable?: boolean` — default **true** (backwards-compatible). `false` → single block `[jp]` regardless of pref.
- `minBlock?: number` — default 1. In `splitBlocks`, a remainder `< minBlock` merges into the last block instead of becoming its own block.
  - ARB: `splittable ✓, preferredBlock 2, minBlock 2` → 4 JP = **[2,2]** (never 1+3, never 2+1+1, never [4]).
  - A 2-JP "pedagogically splittable" subject: `splittable ✓, preferredBlock 1` → **[1,1]**.
  - A 3-JP unsplittable subject: `splittable ☐` → **[3]** (contiguous).

UI: Data Master subjects table gains "Split" checkbox + "Min" number column next to existing "Blok".

### C. Designated joint pairs (customizable, SOFT)

Problem: `jointOk` permits overlap but can't *prefer* it — the solver may still book the pair's sessions on different slots.

Model:
- `Subject.jointPairs?: ID[][]` — groups of rombel IDs configured per jointOk subject. Seed: `TIK → [[VIII-B, X-B]]`, `PJK → [[VII, X-A], [VIII-A, XI], [IX, XII]]` (VIII-B/X-B take TIK, not PJK).
- **Soft semantics**: solver first tries to co-place each pair group as one **joint block** (blocks from paired rombels, same subject+teacher+block-index, bound — one placement emits cells for all group rombels; each rombel still gets its own `rombelOcc` entry; the existing jointOk legality permits the shared teacher slot).
- **Degrade path**: if a joint block can't be seated after normal + evict attempts, its member blocks split back into individual free blocks and are placed normally (jointOk still permits coincidental overlap).
- **Scoring**: each joint-cell left unaligned adds a soft penalty (+20) so best-of-seeds prefers aligned schedules.
- Placement order: pinned → joint blocks → free blocks by size.
- `moveBlock`/`evictAndPlace`: treat joint cells as immovable in repair (v1) so a successful pair never desyncs; a degraded pair is already independent cells.

UI: for each jointOk subject in Data Master, a "Pasangan" editor — list of rombel groups (checkbox sets per rombel, add/remove group). Stored as IDs, displayed as labels.

### E. Subject day/slot windows

A subject may only be scheduled on certain days and/or jams (e.g. PJK restricted to SENIN–RABU because the three schools share one field).

Model (per `Subject`, editable in Data Master):
- `allowedDays?: Day[]` — empty/undefined = all days.
- `allowedJams?: number[]` — jam numbers (1–8), day-index independent so it survives per-day overrides; empty = all.

Solver:
- `candidates()`/`evictAndPlace()` filter runs by day-membership and every slot's `jam` (`jamOf` map slotIdx→jam built from `materializeDay` per day).
- **Hard** for the solver: no candidate may violate the window.
- Pins overriding the window → preflight **warn** (explicit user intent beats the restriction).
- `validate()` warns when a scheduled cell sits outside its subject's window (manual edits included).

UI: per-subject "Hari/Jam" editor — 6 day chips + a jam input (e.g. `1-4` or `1,3,5`). Seed: `PJK → days [SENIN, SELASA, RABU]` as the documented example (editable per semester's needs).

### D. Schedule-side validation

`validate()` gains: joint-pair subject scheduled without its partner at the same slot → warn; unsplittable subject scheduled as non-contiguous cells → warn; cell sequence violating minBlock → warn.

### Files

- `src/types.ts` — `splittable`, `minBlock`, `jointPairs`, `allowedDays`, `allowedJams` on Subject.
- `src/lib/solver.ts` — `splitBlocks(jp, pref, min, splittable)`; day/jam window filtering in candidates + eviction; joint-block expansion with degrade-to-singles fallback; unaligned-pair soft penalty; `jamOf` map from materialized week.
- `src/lib/scheduleChecks.ts` + new `preflight()` — the checks in A and D/E.
- `src/views/MasterData.tsx` — Split/Min columns + Pasangan editor + Hari/Jam window editor.
- `src/views/Scheduler.tsx` — preflight gate before the worker; report rendering.
- `src/seed.ts` — TIK/PJK pairs, ARB minBlock=2, PJK allowedDays Senin–Rabu.

### Verification

- Node esbuild harness (same pattern as before): ARB → only 2+2; unsplittable 3-JP → single contiguous block; TIK VIII-B & X-B same slot when feasible (soft) with fallback proven when infeasible; PJK only lands SENIN–RABU; 264/264 target with 0 clashes.
- UI: Split/Min edits persist; Pasangan editor round-trips; Hari/Jam editor round-trips; preflight blocks on a deliberately broken pin; archived docs unaffected.

## Megaplan — Asatidzah joint-class listing + zebra rows (proposed)

**Problem.** In Jadwal Asatidzah, a teacher's cell shows only ONE rombel under
the subject — but for joint subjects (any `jointOk` subject, not just PJK) the
teacher runs several rombels together at that slot. The Excel convention lists
all of them: `PENJASORKES / IX + XII`. Currently `cells(jam)` in `teacherDoc`
picks a single cell via `find()`, so the rest are invisible.

**Goal.** Every co-located same-subject group appears under the subject as
`ROMBEL + ROMBEL (+ …)` — generic for any subject, derived from the schedule,
no per-subject config. Plus the Excel-style alternating grey band per pair of
jam rows.

### A. Joint-group rombel listing (teacherDoc)

- `cells(jam)` collects ALL cells for the teacher at `(day, slotIdx)` instead
  of `find()` — group by `subjectId`.
- Subject row unchanged. Rombel row joins the group's rombel labels with
  ` + `, ordered by `rombel.order` → `VII + X-A`, `VIII-A + XI`, `IX + XII`,
  TIK `VIII-B + X-B`, JUR joint pins, and any future jointOk subject all work
  identically.
- Non-joint subjects: group has one member → single label as today. No
  `jointPairs` dependency — coincidental co-placement lists too (that's what
  the teacher actually runs).
- Edge — two DIFFERENT subjects at the same slot (clash, only possible by
  manual edit): render the first subject's name; validation already flags the
  clash. Not worth a special UI.

### B. Zebra striping (corrected: applies to BOTH Kelas & Asatidzah)

- The SECOND sub-row of every jam block is shaded light grey — that's the
  teacher-name row in the Kelas doc and the rombel(s) row in the Asatidzah
  doc (both are the `-t` `<tr>` with `.tch` cells). Subject rows stay white →
  alternating look down the table.
- Break rows, all-tahfizh rows, and `.black` cells stay unshaded.
- CSS `.doc .grid2 tr.zx td:not(.black) { background:#f2f2f2; }` added to
  `theme.css` AND mirrored into `DOC_CSS` in `archive.ts` (archived copies
  must render identically; `print-color-adjust: exact` already covers
  printing).

### Verification

- Teacher doc for the PJK teacher shows the three paired groups; TIK teacher
  shows `VIII-B + X-B`; JUR co-pins list both rombels.
- Zebra visible on jam 3–4 and 7–8 blocks in-browser and in a printed/archived
  copy; class docs unchanged.
- `npx tsc -b` + `npm run build` clean.

## Megaplan — Semester↔Pengaturan linkage + workflow polish (IMPLEMENTED)

**Problem 1.** `sem.time` is already per-semester — Pengaturan's "Struktur Hari
& Jam" card edits `sem.time` of the ACTIVE semester and switches correctly.
The real gap: `addSemester()` (Dashboard) seeds `time: defaultTimeConfig()`,
so a newly created semester ignores the time structure the user already tuned.
There is also no way to propagate a bell-time change to other semesters, and
shrinking the slot structure leaves orphan schedule cells/pins silently.

**Problem 2.** The app has a canonical setup flow but never states it — users
land on "Semester" and must guess that Pengaturan (last nav item) is step 1.

### A. Semester-linked settings

- `addSemester()` (no-base path): new semester clones the ACTIVE semester's
  `time` via structuredClone instead of `defaultTimeConfig()`. Curriculum +
  assignments still come from `seedSemester()` (the subject-catalog template
  users already accept). Add a small checkbox "Mulai dari template default"
  for the rare hard-reset case.
- Auto-activate the new semester (`setActiveSemester(s.id)`) — creating then
  clicking "Buka" is a pointless extra step today.
- Settings time card gains a subtle action: "Terapkan struktur jam ini ke
  semua semester" (confirm dialog; deep-copies `tc` into every `s.time`).
  Covers the mid-year bell-change case without a per-semester picker.
- Guard rail on shrinking structure: before persisting a TimeConfig that
  removes schedulable slots, count cells whose `slotIdx` is no longer a
  lesson slot in `materializeWeek(newTc)` → confirm "N sel di luar rentang
  akan dihapus"; prune them + count orphaned `pinnedSlots` as a warn in
  `validate()` ("pin di luar slot pelajaran").

### B. Pengampu Total row — DONE

`tfoot` per rombel card: `Total (N mapel)` + summed JP (extras → `a.jp`,
non-extras → `curriculumJP` — same value displayed, so totals match what the
user sees).

### C. Workflow refinement

1. **Kesiapan checklist** — a derived-state card on the Semester page for the
   active semester, ordered by the canonical flow, each row ✓ / ⚠ + "Buka →":
   1. Struktur jam & branding (Pengaturan)
   2. Data master lengkap (Data Master)
   3. Kurikulum terisi — ≥1 cell > 0 (Struktur)
   4. Semua mapel ada guru — unstaffed count = 0 (Pengampu/Formasi)
   5. Jadwal terisi — sel terjadwal vs total JP (Scheduler)
   6. Arsip approval dibuat (Cetak/Struktur)
   Pure derived state, no schema change; doubles as the "next step" hint.
2. **Empty-state hints** — one-liner per view when its prerequisite is
   missing: Pengampu "Kurikulum masih kosong — isi di Struktur atau impor
   Excel"; Scheduler banner "N mapel belum ada guru — lengkapi di Pengampu";
   Generate disabled with tooltip when assignments = 0.
3. **Label micro-fixes** — semester row button "Buka" → "Aktifkan" (it IS
   activation, not just viewing). Nav rename "Semester" → "Beranda" is
   optional; the card hosts archives + imports + the new checklist.
4. **Optional later**: unify Formasi & Pengampu behind a view toggle (same
   store, two lenses — matrix vs per-rombel list). Keep both for now; the
   checklist points users at the right one.

### Files

- `src/views/Dashboard.tsx` — `addSemester()` time-clone + template checkbox +
  auto-activate; "Aktifkan" label; checklist card.
- `src/views/Settings.tsx` — "Terapkan ke semua semester" + shrink guard.
- `src/lib/scheduleChecks.ts` — out-of-range pin warning.
- `src/views/Pengampu.tsx` — Total row (done), empty-state hint.
- `src/views/Scheduler.tsx` — unstaffed banner + Generate guard.

### Verification

- Create semester → Pengaturan shows the previous semester's times, not
  defaults; template checkbox gives true defaults.
- "Terapkan ke semua" propagates; shrink guard counts/prunes cells correctly.
- Checklist flips: empty curriculum → ⚠ on item 3; staffing a rombel clears
  item 4; Generate fills item 5.
- Pengampu totals match curriculum sums per rombel; extras included.
- `npx tsc -b` + `npm run build` clean.

## Megaplan — Variant subjects / "pecah nama" (IMPLEMENTED)

**Problem.** IKP for XII in Genap is 4 JP officially, but sometimes 2 of those
slots run as teaching practice and must print as a different subject
(IKP-PKM). Treating them as separate assignments double-counts the JP; editing
the curriculum misstates the official structure.

**Design.** Display-only relabeling on top of the parent's quota:

- `Subject.variantOf?: ID` — marks a subject as a display variant of a parent
  (extra-category, no curriculum row). Editable in Data Master ⚙ row.
- `Assignment.variants?: { subjectId, n }[]` — per-rombel declaration: n of
  this assignment's JP render under the variant name. Edited via the 🏷
  popover on Pengampu rows (only shown when a variant exists for the subject).
- `ScheduleCell.variantId?: ID` — tagged by `applyVariantTags(sem)` after
  Generate, resync, and manual putCell. Quota/clashes/tallies still keyed on
  `subjectId`; only display reads `variantId ?? subjectId`.
- Render sites: Scheduler cell, Kelas + Asatidzah + Rekap printables, and the
  class-doc recap table (tallies by effective subject so IKP-PKM shows its own
  row). Formasi shows a `+n CODE` chip on staffed cells.
- `validate()` warns on: variant total > JP, non-variant subject declared,
  stray cell tags without a declaration.
- Seed: `PKM` carries `variantOf: 'sub_IKP'`.

**Limits.** Variant cells keep the parent's teacher (same person runs the
practice). Per-semester by nature — Ganjil unaffected.

## Megaplan — Solver transparency & validation hardening (IMPLEMENTED)

**Problem.** A Generate run on Vercel produced 0/N for ARB/MAT/PJK with no
explanation — `SolverResult.unplaced` existed but the UI only showed a count.
Compounding factors: locked imported cells bypass all constraints silently,
`preflight()` silently skips `jp>0 && !teacherId` assignments, frozen-semester
snapshots hide Data Master edits with no warning outside Print, and the Tahfizh
0-slot warning fired on legitimate configs.

**Shipped.**

- Scheduler: unplaced breakdown card (aggregated per rombel×subject, JP +
  advisory hint: slot rombel habis / window hari/jam / window hari/jam — guru
  penuh / tak muat) + "N terkunci" toolbar count. The guru-penuh hint compares
  total demand of the subject across rombels sharing the teacher against the
  teacher's free slots inside the subject's day/jam window.
- preflight: error on `jp>0 && !teacherId`; joint-pair missing-member warning
  now hints when the rombel is covered only by a variant declaration
  ("varian tidak dihitung sbg assignment").
- validate: window-violation messages mark locked cells "(terkunci)";
  Tahfizh warning only when tfSlots > 0 && mismatch.
- App: global freeze banner when the active semester serves a snapshot.

**Note — TIK.** `jointPairs` resolves against real `sem.assignments`; variant
declarations never create assignments, so a variant-only subject cannot satisfy
a pair. For joint placement (VIII-B + X-B running TIK together), TIK needs real
extra assignments — the variant feature is label-only (IKP-PKM use case).
