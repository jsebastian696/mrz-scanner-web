import { describe, expect, it } from 'vitest';
import { decodeMrz, MrzDecodeError, mrzDateToIso, tryDecodeMrz } from '../src';
import { COL_CEDULA, ESP_ID, MEX_PASSPORT } from './fixtures';

describe('fixtures', () => {
  it('have the ICAO line lengths', () => {
    for (const l of COL_CEDULA) expect(l).toHaveLength(30);
    for (const l of ESP_ID) expect(l).toHaveLength(30);
    for (const l of MEX_PASSPORT) expect(l).toHaveLength(44);
  });
});

describe('decodeMrz', () => {
  it('reads a Colombian digital cédula and takes the NUIP from the optional field', () => {
    const r = decodeMrz(COL_CEDULA);
    expect(r.format).toBe('TD1');
    expect(r.valid).toBe(true);
    expect(r.issuingCountry).toBe('COL');
    expect(r.documentNumber).toBe('000000012');
    expect(r.idNumber).toBe('1234567890');
    expect(r.surnames).toBe('VELEZ RUIZ');
    expect(r.lastName1).toBe('VELEZ');
    expect(r.lastName2).toBe('RUIZ');
    expect(r.givenNames).toBe('ANA MARIA');
    expect(r.firstName1).toBe('ANA');
    expect(r.firstName2).toBe('MARIA');
    expect(r.sex).toBe('F');
    expect(r.birthDate).toBe('1988-08-21');
    expect(r.expiryDate).toBe('2031-01-30');
    expect(r.nationality).toBe('COL');
    expect(r.lines).toEqual(COL_CEDULA);
  });

  it('reads a generic TD1 ID card and uses the document number', () => {
    const r = decodeMrz(ESP_ID);
    expect(r.documentCode).toBe('ID');
    expect(r.idNumber).toBe('BAA000589');
    expect(r.personalNumber).toBe('99999999R');
    expect(r.firstName1).toBe('JUAN');
    expect(r.sex).toBe('M');
  });

  it('reads a TD3 passport', () => {
    const r = decodeMrz(MEX_PASSPORT);
    expect(r.format).toBe('TD3');
    expect(r.documentCode).toBe('P');
    expect(r.idNumber).toBe('G12345678');
    expect(r.surnames).toBe('HERNANDEZ SOTO');
    expect(r.givenNames).toBe('LUCIA');
    expect(r.birthDate).toBe('1995-05-17');
    expect(r.expiryDate).toBe('2030-06-20');
  });

  it('accepts a single string with line breaks', () => {
    expect(decodeMrz(MEX_PASSPORT.join('\n')).idNumber).toBe('G12345678');
  });

  it('throws check-digit-failed when a digit is wrong', () => {
    const broken = [...COL_CEDULA];
    broken[1] = broken[1]!.replace('880821', '880822');
    expect(() => decodeMrz(broken)).toThrowError(MrzDecodeError);
    try {
      decodeMrz(broken);
    } catch (e) {
      expect((e as MrzDecodeError).code).toBe('check-digit-failed');
    }
  });

  it('throws invalid-mrz on garbage', () => {
    try {
      decodeMrz(['NOT AN MRZ', 'NOPE', 'NO']);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(MrzDecodeError);
      expect((e as MrzDecodeError).code).toBe('invalid-mrz');
    }
  });
});

describe('tryDecodeMrz', () => {
  it('auto-corrects a typical OCR confusion (O instead of 0 in a date)', () => {
    const noisy = [...COL_CEDULA];
    noisy[1] = noisy[1]!.replace('880821', '88O821');
    const a = tryDecodeMrz(noisy);
    expect(a).not.toBeNull();
    expect(a!.keyValid).toBe(true);
    expect(a!.data.birthDate).toBe('1988-08-21');
  });

  it('returns null instead of throwing', () => {
    expect(tryDecodeMrz(['', '', ''])).toBeNull();
  });
});

describe('mrzDateToIso', () => {
  const now = new Date('2026-06-01');
  it('birth dates after the current year belong to the 1900s', () => {
    expect(mrzDateToIso('880821', 'birth', now)).toBe('1988-08-21');
    expect(mrzDateToIso('100115', 'birth', now)).toBe('2010-01-15');
  });
  it('expiry dates look ahead', () => {
    expect(mrzDateToIso('310130', 'expiry', now)).toBe('2031-01-30');
    expect(mrzDateToIso('700101', 'expiry', now)).toBe('2070-01-01');
    expect(mrzDateToIso('990101', 'expiry', now)).toBe('1999-01-01');
  });
  it('handles the century wrap for expiry dates', () => {
    expect(mrzDateToIso('050101', 'expiry', new Date('2060-01-01'))).toBe('2105-01-01');
    expect(mrzDateToIso('550101', 'expiry', new Date('2060-01-01'))).toBe('2055-01-01');
  });
  it('rejects invalid input', () => {
    expect(mrzDateToIso('')).toBe('');
    expect(mrzDateToIso('88082')).toBe('');
    expect(mrzDateToIso('889921')).toBe('');
  });
});

describe('ICAO specimen', () => {
  it('reads the German ID card specimen (TD1, single-letter country code)', () => {
    const r = decodeMrz([
      'IDD<<T220001293<<<<<<<<<<<<<<<',
      '6408125<2010315D<<<<<<<<<<<<<4',
      'MUSTERMANN<<ERIKA<<<<<<<<<<<<<',
    ]);
    expect(r.valid).toBe(true);
    expect(r.issuingCountry).toBe('D');
    expect(r.idNumber).toBe('T22000129');
    expect(r.surnames).toBe('MUSTERMANN');
    expect(r.givenNames).toBe('ERIKA');
  });
});
