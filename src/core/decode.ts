import { parse, type ParseResult } from 'mrz';
import type { MrzFormat, MrzResult, MrzSex } from '../types';

/** Error thrown by the strict decoder. `code` is stable; `message` is for humans. */
export class MrzDecodeError extends Error {
  readonly code: 'invalid-mrz' | 'check-digit-failed' | 'unsupported-format';
  constructor(code: MrzDecodeError['code'], message?: string) {
    super(message ?? code);
    this.name = 'MrzDecodeError';
    this.code = code;
  }
}

const SUPPORTED: readonly MrzFormat[] = ['TD1', 'TD2', 'TD3'];

/**
 * Converts an MRZ date `YYMMDD` to ISO `YYYY-MM-DD`.
 *
 * MRZ dates only carry two digits for the year, so the century is inferred:
 *  - `birth`:  a year greater than the current one belongs to the 1900s.
 *  - `expiry`: documents expire in the future, so the window moves 50 years ahead.
 *
 * Returns `''` when the input is not a plausible date.
 */
export function mrzDateToIso(
  yymmdd: string | null | undefined,
  kind: 'birth' | 'expiry' = 'birth',
  now: Date = new Date(),
): string {
  const digits = (yymmdd ?? '').replace(/\D/g, '');
  if (digits.length !== 6) return '';
  const yy = Number(digits.slice(0, 2));
  const mm = digits.slice(2, 4);
  const dd = digits.slice(4, 6);
  const m = Number(mm);
  const d = Number(dd);
  if (m < 1 || m > 12 || d < 1 || d > 31) return '';

  const currentYY = now.getFullYear() % 100;
  const pivot = kind === 'expiry' ? (currentYY + 50) % 100 : currentYY;
  let century: number;
  if (kind === 'expiry' && currentYY + 50 >= 100) {
    // Window wraps around the century (e.g. 2060 → pivot 10).
    century = yy > pivot ? 2000 : 2100;
  } else {
    century = yy > pivot ? 1900 : 2000;
  }
  return `${century + yy}-${mm}-${dd}`;
}

function sexFrom(value: string | null | undefined): MrzSex {
  if (value === 'male') return 'M';
  if (value === 'female') return 'F';
  return 'U';
}

function splitFirst(full: string): [string, string] {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return ['', ''];
  return [parts[0]!, parts.slice(1).join(' ')];
}

const clean = (v: string | null | undefined): string => (v ?? '').replace(/</g, ' ').trim();

/**
 * Country specific rules for the "number a person would type".
 * Keep this list small and documented: each entry needs a sample in the tests.
 */
function pickIdNumber(r: ParseResult, documentNumber: string, personalNumber: string): string {
  const f = r.fields;
  // Colombia, digital cédula (TD1, code I*): the serial is in `documentNumber`
  // and the citizen number (NUIP) lives in the second optional field.
  if (r.format === 'TD1' && f.issuingState === 'COL' && (f.documentCode ?? '').startsWith('I')) {
    const nuip = (f.optional2 ?? '').replace(/\D/g, '');
    if (nuip.length >= 6) return nuip;
  }
  return documentNumber || personalNumber;
}

function toResult(r: ParseResult, lines: string[]): MrzResult {
  const f = r.fields;
  const surnames = clean(f.lastName);
  const givenNames = clean(f.firstName);
  const [lastName1, lastName2] = splitFirst(surnames);
  const [firstName1, firstName2] = splitFirst(givenNames);
  const documentNumber = clean(f.documentNumber).replace(/\s+/g, '');
  const personalNumber = clean(f.personalNumber ?? f.optional1 ?? f.optional ?? '').replace(/\s+/g, '');

  return {
    format: r.format as MrzFormat,
    documentCode: clean(f.documentCode),
    issuingCountry: clean(f.issuingState),
    documentNumber,
    personalNumber,
    idNumber: pickIdNumber(r, documentNumber, personalNumber),
    surnames,
    givenNames,
    lastName1,
    lastName2,
    firstName1,
    firstName2,
    birthDate: mrzDateToIso(f.birthDate, 'birth'),
    expiryDate: mrzDateToIso(f.expirationDate, 'expiry'),
    sex: sexFrom(f.sex),
    nationality: clean(f.nationality),
    valid: Boolean(r.valid),
    lines: [...lines],
  };
}

function safeParse(lines: string[], autocorrect: boolean): ParseResult | null {
  try {
    const r = parse(lines, { autocorrect });
    return SUPPORTED.includes(r.format as MrzFormat) ? r : null;
  } catch {
    return null;
  }
}

/**
 * Strict decoder: parses MRZ lines and throws unless every check digit validates.
 *
 * ```ts
 * const data = decodeMrz([
 *   'IDD<<T220001293<<<<<<<<<<<<<<<',
 *   '6408125<2010315D<<<<<<<<<<<<<4',
 *   'MUSTERMANN<<ERIKA<<<<<<<<<<<<<',
 * ]);
 * ```
 *
 * @throws {MrzDecodeError}
 */
export function decodeMrz(lines: string[] | string): MrzResult {
  const arr = typeof lines === 'string' ? lines.split(/\r?\n/) : lines;
  let r: ParseResult;
  try {
    r = parse(arr);
  } catch (e) {
    throw new MrzDecodeError('invalid-mrz', e instanceof Error ? e.message : 'Unreadable MRZ');
  }
  if (!SUPPORTED.includes(r.format as MrzFormat)) {
    throw new MrzDecodeError('unsupported-format', `Format ${r.format} is not supported`);
  }
  if (!r.valid) {
    throw new MrzDecodeError('check-digit-failed', 'The MRZ check digits did not validate');
  }
  return toResult(r, arr);
}

/** Result of a tolerant decode attempt. */
export interface MrzAttempt {
  data: MrzResult;
  /** Every check digit validated. */
  valid: boolean;
  /** Document number and birth date check digits validated. */
  keyValid: boolean;
}

/**
 * Tolerant decoder for camera streams: never throws. Uses the check digits to
 * auto-correct typical OCR confusions (O/0, I/1, B/8…) and reports how
 * trustworthy the read is. Returns `null` when not even a document number came out.
 */
export function tryDecodeMrz(lines: string[]): MrzAttempt | null {
  const r = safeParse(lines, true);
  if (!r) return null;
  if (!clean(r.fields.documentNumber)) return null;
  const ok = (field: string) => r.details.some((d) => d.field === field && d.valid);
  const keyValid = ok('documentNumberCheckDigit') && ok('birthDateCheckDigit');
  return { data: toResult(r, lines), valid: Boolean(r.valid), keyValid };
}
