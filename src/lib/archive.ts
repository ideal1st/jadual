import { AppData, MasterSnapshot, Semester } from '../types';

/** Standalone print stylesheet — keep in sync with the .doc rules in theme.css. */
export const DOC_CSS = `
* { box-sizing: border-box; }
body { margin: 0; font-family: 'Times New Roman', serif; color: #000; background: #fff; }
.doc { width: 100%; max-width: 1120px; margin: 0 auto 24px; padding: 8px 4px; page-break-after: always; }
.doc:last-child { page-break-after: auto; }
.doc h1, .doc h2, .doc h3 { text-align: center; margin: 0; font-size: 15px; letter-spacing: .5px; }
.dochead { display: flex; align-items: flex-start; gap: 16px; }
.dochead .logo { height: 56px; width: auto; }
.dochead .logo-pair { display: flex; gap: 8px; }
.dochead .titles { flex: 1; padding-top: 2px; }
.doc table { border-collapse: collapse; width: 100%; }
.doc table.grid2 td, .doc table.grid2 th { border: 1px solid #000; padding: 2px 4px; font-size: 11px; text-align: center; }
.doc td.black { background: #000 !important; }
.doc table.grid2 tr.zx td:not(.black) { background: #f2f2f2; }
.doc table.grid2 thead th { background: #f2f2f2; }
.doc .subj { font-weight: bold; font-size: 11px; }
.doc .tch { font-size: 10px; }
.doc .mut { color: #555; }
.doc .sig { display: flex; justify-content: space-around; margin-top: 28px; text-align: center; }
.doc table.rekap th { background: #eef2f0; }
.doc tr.dayhdr th { background: #e6efe9; font-size: 11px; }
.doc td.time { font-size: 9px; white-space: nowrap; }
.doc td.rk { padding: 1px 3px; line-height: 1.15; }
.doc .tk { font-size: 9px; }
.doc .legend { display: flex; flex-wrap: wrap; gap: 2px 14px; margin-top: 8px; font-size: 10px; }
.doc .legend i { display: inline-block; width: 10px; height: 10px; border: 1px solid #000; margin-right: 4px; }
.doc td, .doc .legend i { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
@media print { @page { size: A4 landscape; margin: 10mm; } }
`;

/** Wrap rendered .doc markup into a complete standalone HTML file. */
export function buildStandaloneHtml(title: string, docHtmls: string[]): string {
  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>${DOC_CSS}</style>
</head>
<body>
${docHtmls.join('\n')}
</body>
</html>`;
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Clone a .doc element and rewrite its <img src> to data URLs (self-contained archive). */
export async function inlineImages(el: HTMLElement): Promise<string> {
  const clone = el.cloneNode(true) as HTMLElement;
  const imgs = [...clone.querySelectorAll('img')];
  await Promise.all(imgs.map(async img => {
    const src = img.getAttribute('src');
    if (!src || src.startsWith('data:')) return;
    try {
      const res = await fetch(src);
      const blob = await res.blob();
      img.setAttribute('src', await blobToDataUrl(blob));
    } catch { /* keep original src on failure */ }
  }));
  return clone.outerHTML;
}

const blobToDataUrl = (blob: Blob): Promise<string> =>
  new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result as string);
    fr.onerror = rej;
    fr.readAsDataURL(blob);
  });

/** Deep-clone the live masters + branding as this semester's frozen copy. */
export const snapshotOf = (data: AppData): MasterSnapshot => ({
  takenAt: new Date().toISOString(),
  subjects: structuredClone(data.subjects),
  teachers: structuredClone(data.teachers),
  rombels: structuredClone(data.rombels),
  branding: structuredClone(data.branding),
});

/** Stamp the semester's frozen masters on first archive / manual freeze. */
export function ensureSnapshot(sem: Semester, data: AppData): void {
  sem.snapshot ??= snapshotOf(data);
}

/** Serializable state bundle for external archival + re-import.
 *  `archives` are stripped — the bundle carries the semester's data state only. */
export function serializeBundle(sem: Semester): string {
  const { archives: _archives, ...rest } = sem;
  return JSON.stringify({
    format: 'ks-semester-bundle',
    exportedAt: new Date().toISOString(),
    semester: rest,
    snapshot: sem.snapshot ?? null,
  }, null, 2);
}

/** Parse a re-imported bundle; returns the semester (new id) or an error string. */
export function parseBundle(text: string): { semester: Semester } | { error: string } {
  try {
    const b = JSON.parse(text);
    if (b?.format !== 'ks-semester-bundle' || !b.semester?.assignments)
      return { error: 'Bukan berkas arsip semester' };
    return { semester: b.semester as Semester };
  } catch (e) {
    return { error: String(e) };
  }
}

export function downloadText(filename: string, text: string, mime = 'text/plain'): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: mime }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export function openBlobHtml(html: string): void {
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export const archiveLabel = (prefix: string): string =>
  `${prefix} — ${new Date().toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`;

export const safeFilename = (s: string): string =>
  s.replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80);
