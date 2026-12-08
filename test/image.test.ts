import { describe, expect, it } from 'vitest';
import { binarize, coverCropToFrame, otsuThreshold, preprocessForOcr, toGrayscaleHistogram } from '../src';

const gray = (values: number[]) => {
  const out = new Uint8ClampedArray(values.length * 4);
  values.forEach((v, i) => out.set([v, v, v, 255], i * 4));
  return out;
};

describe('toGrayscaleHistogram', () => {
  it('counts every pixel', () => {
    const hist = toGrayscaleHistogram(gray([0, 128, 255, 255]));
    expect(hist.reduce((s, n) => s + n, 0)).toBe(4);
    expect(hist[255]).toBe(2);
  });
  it('uses Rec. 601 luminance', () => {
    const red = new Uint8ClampedArray([255, 0, 0, 255]);
    toGrayscaleHistogram(red);
    expect([red[0], red[1], red[2]]).toEqual([76, 76, 76]);
  });
});

describe('otsuThreshold / binarize', () => {
  it('splits a bimodal histogram', () => {
    const hist = new Uint32Array(256);
    hist[40] = 500;
    hist[200] = 500;
    const t = otsuThreshold(hist);
    expect(t).toBeGreaterThanOrEqual(40);
    expect(t).toBeLessThan(200);
  });
  it('empty histogram → 127', () => {
    expect(otsuThreshold(new Uint32Array(256))).toBe(127);
  });
  it('binarizes around the threshold', () => {
    const px = gray([30, 220]);
    binarize(px, 128);
    expect(px[0]).toBe(0);
    expect(px[4]).toBe(255);
  });
});

describe('preprocessForOcr', () => {
  it('stretches contrast and stays gray', () => {
    const px = gray([100, 100, 150, 150]);
    preprocessForOcr(px);
    expect(px[0]).toBe(0);
    expect(px[8]).toBe(255);
    for (let i = 0; i < px.length; i += 4) expect(px[i]).toBe(px[i + 2]);
  });
});

describe('coverCropToFrame', () => {
  it('is the identity when the box has the same aspect ratio', () => {
    const r = coverCropToFrame({ x: 0.1, y: 0.2, w: 0.5, h: 0.5 }, { width: 1000, height: 500 }, { width: 500, height: 250 });
    expect(r).toEqual({ sx: 100, sy: 100, sw: 500, sh: 250 });
  });
  it('accounts for the part hidden by object-fit: cover', () => {
    // 16:9 frame shown in a square box: the sides are cropped.
    const r = coverCropToFrame({ x: 0, y: 0, w: 1, h: 1 }, { width: 1920, height: 1080 }, { width: 500, height: 500 });
    expect(r.sy).toBe(0);
    expect(r.sh).toBe(1080);
    expect(r.sx).toBeCloseTo(420);
    expect(r.sw).toBeCloseTo(1080);
  });
});
