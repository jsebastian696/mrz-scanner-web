import type { MrzFormat, MrzResult } from '../types';
import { tryDecodeMrz } from './decode';
import { preprocessForOcr } from './image';
import { createMrzOcr, type MrzOcr, type OcrOptions } from './ocr';
import { ScanError } from './support';
import { sanitizeMrzText } from './voting';

export interface ScanImageOptions {
  /** Only accept this MRZ layout. */
  format?: MrzFormat;
  /** OCR model options (ignored when `ocr` is given). */
  ocr?: OcrOptions;
  /** Reuse an OCR worker you already created with `createMrzOcr()`. */
  worker?: MrzOcr;
  /** Return a reading even if some check digits fail (`valid: false`). Default false. */
  allowInvalid?: boolean;
}

type ImageInput = Blob | HTMLImageElement | HTMLCanvasElement | ImageBitmap | string;

interface Source {
  image: CanvasImageSource;
  width: number;
  height: number;
}

async function load(input: ImageInput): Promise<Source> {
  if (typeof input === 'string') {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = input;
    await img.decode();
    return { image: img, width: img.naturalWidth, height: img.naturalHeight };
  }
  if (input instanceof Blob) {
    const bmp = await createImageBitmap(input);
    return { image: bmp, width: bmp.width, height: bmp.height };
  }
  if (typeof HTMLImageElement !== 'undefined' && input instanceof HTMLImageElement) {
    if (!input.complete) await input.decode();
    return { image: input, width: input.naturalWidth, height: input.naturalHeight };
  }
  return { image: input, width: input.width, height: input.height };
}

/** Draws the image from `fromY` (fraction) down, scaled to a sane OCR width. */
function region(src: Source, fromY: number): HTMLCanvasElement {
  const sy = Math.round(src.height * fromY);
  const sh = src.height - sy;
  const targetW = Math.min(2000, Math.max(1000, src.width));
  const scale = targetW / src.width;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(src.width * scale);
  canvas.height = Math.round(sh * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(src.image, 0, sy, src.width, sh, 0, 0, canvas.width, canvas.height);
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  preprocessForOcr(img.data);
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Reads the MRZ from a still picture: a file from `<input type="file">`, an
 * `<img>`, a canvas, a bitmap or a URL. Useful as a fallback on desktops
 * without a camera, or to process uploads.
 *
 * @throws {ScanError} `no-mrz` when no trustworthy MRZ was found.
 */
export async function scanImage(input: ImageInput, options: ScanImageOptions = {}): Promise<MrzResult> {
  const src = await load(input);
  const ocr = options.worker ?? (await createMrzOcr(options.ocr).catch((e: unknown) => {
    throw new ScanError('ocr-load-failed', e instanceof Error ? e.message : undefined);
  }));
  let fallback: MrzResult | null = null;
  try {
    // The MRZ is at the bottom: try the lower part first (less noise), then everything.
    for (const fromY of [0.55, 0.35, 0]) {
      const text = await ocr.recognize(region(src, fromY));
      const candidate = sanitizeMrzText(text, options.format);
      if (!candidate) continue;
      const attempt = tryDecodeMrz(candidate.lines);
      if (attempt?.valid) return attempt.data;
      if (attempt?.keyValid && !fallback) fallback = attempt.data;
    }
  } finally {
    if (!options.worker) void ocr.terminate();
  }
  if (fallback && options.allowInvalid) return fallback;
  throw new ScanError('no-mrz', 'No readable MRZ found in the image');
}
