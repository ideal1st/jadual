/** Parse TSV/clipboard grid text into string matrix. */
export function parsePaste(text: string): string[][] {
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter(l => l.trim().length > 0)
    .map(l => l.split('\t').map(c => c.trim()));
}
