/**
 * Image pre-processing for MRZ OCR. Pure functions over RGBA pixel data
 * (`Uint8ClampedArray`) — no DOM, easy to test.
 */

/** Converts RGBA to luminance (Rec. 601) in place and returns a 256-bin histogram. */
export function toGrayscaleHistogram(rgba: Uint8ClampedArray): Uint32Array {
  const hist = new Uint32Array(256);
  for (let i = 0; i < rgba.length; i += 4) {
    const y = (rgba[i]! * 0.299 + rgba[i + 1]! * 0.587 + rgba[i + 2]! * 0.114) | 0;
    rgba[i] = y;
    rgba[i + 1] = y;
    rgba[i + 2] = y;
    hist[y]!++;
  }
  return hist;
}

/** Otsu threshold: the level that maximizes between-class variance. */
export function otsuThreshold(hist: Uint32Array): number {
  let total = 0;
  let sum = 0;
  for (let i = 0; i < 256; i++) {
    total += hist[i]!;
    sum += i * hist[i]!;
  }
  if (total === 0) return 127;
  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let threshold = 127;
  for (let t = 0; t < 256; t++) {
    wB += hist[t]!;
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t]!;
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > maxVar) {
      maxVar = between;
      threshold = t;
    }
  }
  return threshold;
}

/** Binarizes grayscale RGBA in place: dark text → 0, light background → 255. */
export function binarize(rgba: Uint8ClampedArray, threshold: number): void {
  for (let i = 0; i < rgba.length; i += 4) {
    const v = rgba[i]! <= threshold ? 0 : 255;
    rgba[i] = v;
    rgba[i + 1] = v;
    rgba[i + 2] = v;
  }
}

/**
 * Grayscale + percentile contrast stretch (clips the darkest 2 % and the
 * brightest 2 %, robust to glare and shadows). Does NOT binarize: Tesseract's
 * LSTM engine prefers to binarize internally. Mutates `rgba`.
 */
export function preprocessForOcr(rgba: Uint8ClampedArray): void {
  const hist = toGrayscaleHistogram(rgba);
  let total = 0;
  for (let i = 0; i < 256; i++) total += hist[i]!;
  if (total === 0) return;

  const percentile = (p: number) => {
    const target = total * p;
    let acc = 0;
    for (let i = 0; i < 256; i++) {
      acc += hist[i]!;
      if (acc >= target) return i;
    }
    return 255;
  };
  const lo = percentile(0.02);
  const hi = percentile(0.98);
  const range = hi - lo || 1;
  for (let i = 0; i < rgba.length; i += 4) {
    let v = ((rgba[i]! - lo) / range) * 255;
    v = v < 0 ? 0 : v > 255 ? 255 : v;
    const g = v | 0;
    rgba[i] = g;
    rgba[i + 1] = g;
    rgba[i + 2] = g;
  }
}

/**
 * Maps a crop rectangle (fractions of what the user SEES in a `<video>` with
 * `object-fit: cover`) to pixel coordinates in the real video frame.
 */
export function coverCropToFrame(
  crop: { x: number; y: number; w: number; h: number },
  frame: { width: number; height: number },
  box: { width: number; height: number },
): { sx: number; sy: number; sw: number; sh: number } {
  const vw = frame.width;
  const vh = frame.height;
  const cw = box.width || vw;
  const ch = box.height || vh;
  const scale = Math.max(cw / vw, ch / vh);
  const hiddenX = (vw * scale - cw) / 2;
  const hiddenY = (vh * scale - ch) / 2;
  let sx = (crop.x * cw + hiddenX) / scale;
  let sy = (crop.y * ch + hiddenY) / scale;
  let sw = (crop.w * cw) / scale;
  let sh = (crop.h * ch) / scale;
  sx = Math.max(0, Math.min(sx, vw));
  sy = Math.max(0, Math.min(sy, vh));
  sw = Math.max(0, Math.min(sw, vw - sx));
  sh = Math.max(0, Math.min(sh, vh - sy));
  return { sx, sy, sw, sh };
}
