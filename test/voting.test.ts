import { describe, expect, it } from 'vitest';
import { looksLikeMrzLine, MrzVotes, sanitizeMrzText, tryDecodeMrz } from '../src';
import { COL_CEDULA, MEX_PASSPORT } from './fixtures';

describe('looksLikeMrzLine', () => {
  it('accepts MRZ lines and rejects normal text', () => {
    expect(looksLikeMrzLine(COL_CEDULA[0]!)).toBe(true);
    expect(looksLikeMrzLine('HOLA')).toBe(false);
    expect(looksLikeMrzLine('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123')).toBe(false);
  });
});

describe('sanitizeMrzText', () => {
  it('extracts a TD1 from noisy OCR text', () => {
    const text = `REPUBLICA DE COLOMBIA\nfirma\n${COL_CEDULA.join('\n')}\n`;
    const c = sanitizeMrzText(text);
    expect(c?.format).toBe('TD1');
    expect(c?.lines).toEqual(COL_CEDULA);
  });

  it('extracts a TD3 from noisy OCR text', () => {
    const c = sanitizeMrzText(`PASAPORTE\n${MEX_PASSPORT.join('\n')}`);
    expect(c?.format).toBe('TD3');
    expect(c?.lines).toEqual(MEX_PASSPORT);
  });

  it('removes spaces, lowercases and pads short lines', () => {
    const spaced = COL_CEDULA[0]!.toLowerCase().replace(/(.{5})/g, '$1 ');
    const c = sanitizeMrzText([spaced, COL_CEDULA[1], COL_CEDULA[2]!.slice(0, 27)].join('\n'));
    expect(c?.lines[0]).toBe(COL_CEDULA[0]);
    expect(c?.lines[2]).toHaveLength(30);
  });

  it('respects a preferred format', () => {
    expect(sanitizeMrzText(COL_CEDULA.join('\n'), 'TD3')).toBeNull();
  });

  it('returns null when nothing looks like an MRZ', () => {
    expect(sanitizeMrzText('just some words')).toBeNull();
    expect(sanitizeMrzText('')).toBeNull();
  });
});

describe('MrzVotes', () => {
  it('recovers the truth from frames that are each slightly wrong', () => {
    const votes = new MrzVotes();
    const frames = [0, 1, 2].map((i) => {
      // Corrupt a different position in every frame.
      const lines = [...COL_CEDULA];
      const row = lines[i]!;
      lines[i] = row.slice(0, 3) + 'X' + row.slice(4);
      return lines;
    });
    for (const lines of [...frames, COL_CEDULA]) votes.add({ format: 'TD1', lines });
    expect(votes.count()).toBe(4);
    expect(votes.consensus()?.lines).toEqual(COL_CEDULA);
    expect(tryDecodeMrz(votes.consensus()!.lines)?.valid).toBe(true);
  });

  it('keeps formats apart and reports the leader', () => {
    const votes = new MrzVotes();
    votes.add({ format: 'TD3', lines: MEX_PASSPORT });
    votes.add({ format: 'TD1', lines: COL_CEDULA });
    votes.add({ format: 'TD1', lines: COL_CEDULA });
    expect(votes.leader()).toBe('TD1');
    expect(votes.count('TD3')).toBe(1);
    expect(votes.consensus('TD3')?.lines).toEqual(MEX_PASSPORT);
  });

  it('reset clears everything', () => {
    const votes = new MrzVotes();
    votes.add({ format: 'TD1', lines: COL_CEDULA });
    votes.reset();
    expect(votes.count()).toBe(0);
    expect(votes.consensus()).toBeNull();
  });
});
