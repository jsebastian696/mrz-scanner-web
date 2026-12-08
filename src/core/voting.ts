/**
 * Pure helpers to read an MRZ out of a camera stream.
 *
 * A video gives you many frames, each with different OCR mistakes. Instead of
 * trusting any single frame we accumulate votes per character position and keep
 * the most voted character. Together with the MRZ check digits this converges to
 * the right reading even when no single frame was perfect.
 */
import type { MrzFormat } from '../types';

/** Valid MRZ alphabet (ICAO 9303): A–Z, 0–9 and the `<` filler. */
export const MRZ_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<';

/** Shape of every supported layout. */
export const MRZ_SHAPES: Record<MrzFormat, { lines: number; cols: number }> = {
  TD1: { lines: 3, cols: 30 },
  TD2: { lines: 2, cols: 36 },
  TD3: { lines: 2, cols: 44 },
};

/** Does the line look like an MRZ line? (mostly A–Z/0–9/<, long enough, has a `<`). */
export function looksLikeMrzLine(line: string): boolean {
  if (line.length < 16) return false;
  const valid = (line.match(/[A-Z0-9<]/g) ?? []).length;
  return valid / line.length > 0.7 && line.includes('<');
}

/** MRZ candidate extracted from raw OCR text. */
export interface MrzCandidate {
  format: MrzFormat;
  lines: string[];
}

const fit = (line: string, cols: number) => line.slice(0, cols).padEnd(cols, '<');

/**
 * Cleans raw OCR text into MRZ lines of the right length, or `null` if no MRZ
 * is visible. The MRZ sits at the bottom of the document, so the last matching
 * lines win.
 *
 * @param prefer Restrict detection to one format (e.g. `'TD3'` for passports).
 */
export function sanitizeMrzText(text: string, prefer?: MrzFormat): MrzCandidate | null {
  const cleaned = (text ?? '')
    .toUpperCase()
    .split(/\r?\n/)
    .map((l) => l.replace(/[^A-Z0-9<]/g, ''))
    .filter((l) => l.length > 0);
  const mrzish = cleaned.filter(looksLikeMrzLine);
  if (mrzish.length < 2) return null;

  const options: MrzFormat[] = prefer ? [prefer] : ['TD1', 'TD3', 'TD2'];
  let best: { format: MrzFormat; score: number } | null = null;
  for (const format of options) {
    const { lines, cols } = MRZ_SHAPES[format];
    if (mrzish.length < lines) continue;
    const tail = mrzish.slice(-lines);
    // Average distance between the OCR'd length and the expected one.
    const score = tail.reduce((s, l) => s + Math.abs(l.length - cols), 0) / lines;
    if (score <= 6 && (!best || score < best.score)) best = { format, score };
  }
  if (!best) return null;
  const { lines, cols } = MRZ_SHAPES[best.format];
  return { format: best.format, lines: mrzish.slice(-lines).map((l) => fit(l, cols)) };
}

/**
 * Per-format vote accumulator. Create one per scan session and feed it every
 * sanitized frame; `consensus()` returns the most voted reading.
 */
export class MrzVotes {
  private readonly tables = new Map<MrzFormat, Array<Record<string, number>>>();
  private readonly counts = new Map<MrzFormat, number>();

  add(candidate: MrzCandidate): void {
    const { lines, cols } = MRZ_SHAPES[candidate.format];
    let table = this.tables.get(candidate.format);
    if (!table) {
      table = Array.from({ length: lines * cols }, () => ({}));
      this.tables.set(candidate.format, table);
    }
    for (let r = 0; r < lines; r++) {
      const line = candidate.lines[r] ?? '';
      for (let c = 0; c < cols; c++) {
        const ch = line[c] ?? '<';
        const cell = table[r * cols + c]!;
        cell[ch] = (cell[ch] ?? 0) + 1;
      }
    }
    this.counts.set(candidate.format, (this.counts.get(candidate.format) ?? 0) + 1);
  }

  /** Format with the most observations so far, if any. */
  leader(): MrzFormat | null {
    let best: MrzFormat | null = null;
    let n = 0;
    for (const [format, count] of this.counts) {
      if (count > n) {
        n = count;
        best = format;
      }
    }
    return best;
  }

  /** Number of frames accumulated for `format` (or for the leader). */
  count(format: MrzFormat | null = this.leader()): number {
    return format ? (this.counts.get(format) ?? 0) : 0;
  }

  /** Most voted character per position for `format` (or for the leader). */
  consensus(format: MrzFormat | null = this.leader()): MrzCandidate | null {
    if (!format) return null;
    const table = this.tables.get(format);
    if (!table) return null;
    const { lines, cols } = MRZ_SHAPES[format];
    const out: string[] = [];
    for (let r = 0; r < lines; r++) {
      let line = '';
      for (let c = 0; c < cols; c++) {
        const cell = table[r * cols + c]!;
        let best = '<';
        let bestN = -1;
        for (const ch of Object.keys(cell)) {
          if (cell[ch]! > bestN) {
            bestN = cell[ch]!;
            best = ch;
          }
        }
        line += best;
      }
      out.push(line);
    }
    return { format, lines: out };
  }

  reset(): void {
    this.tables.clear();
    this.counts.clear();
  }
}
