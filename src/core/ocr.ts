import { MRZ_CHARS } from './voting';

/** Where the OCR model comes from. Defaults work out of the box via jsDelivr. */
export interface OcrOptions {
  /**
   * Tesseract language/model name. Default `ocrb_int`: an LSTM model trained on
   * the OCR-B font used by every MRZ (≈1.5 MB, downloaded once and cached).
   */
  lang?: string;
  /** Base URL that serves `<lang>.traineddata`. Self-host it for offline / strict CSP. */
  langPath?: string;
  /** Whether the model file at `langPath` is gzipped. Default `false`. */
  gzip?: boolean;
  /** Model used if the main one fails to load. Default `eng`. Set `false` to disable. */
  fallbackLang?: string | false;
  /** Extra options forwarded to `tesseract.js` `createWorker` (workerPath, corePath…). */
  workerOptions?: Record<string, unknown>;
}

export const DEFAULT_OCR: Required<Omit<OcrOptions, 'workerOptions'>> = {
  lang: 'ocrb_int',
  langPath: 'https://cdn.jsdelivr.net/gh/Shreeshrii/tessdata_ocrb@master',
  gzip: false,
  fallbackLang: 'eng',
};

type TesseractModule = typeof import('tesseract.js');
type Worker = Awaited<ReturnType<TesseractModule['createWorker']>>;

/** A ready-to-use OCR worker tuned for MRZ text. */
export interface MrzOcr {
  /** Model that actually loaded (`ocrb_int` or the fallback). */
  readonly model: string;
  recognize(image: HTMLCanvasElement | OffscreenCanvas | ImageBitmap | Blob): Promise<string>;
  terminate(): Promise<void>;
}

/**
 * Creates a persistent Tesseract worker configured for MRZ: whitelist of the
 * MRZ alphabet, single text block, dictionaries off. Reusing one worker across
 * frames is what makes OCR on a live stream viable.
 *
 * `tesseract.js` is imported lazily, so it never lands in your main bundle.
 */
export async function createMrzOcr(options: OcrOptions = {}): Promise<MrzOcr> {
  const o = { ...DEFAULT_OCR, ...options };
  const T: TesseractModule = await import('tesseract.js');
  const extra = options.workerOptions ?? {};

  let worker: Worker;
  let model = o.lang;
  try {
    worker = await T.createWorker(o.lang, T.OEM.LSTM_ONLY, {
      langPath: o.langPath,
      gzip: o.gzip,
      ...extra,
    });
  } catch (e) {
    if (!o.fallbackLang) throw e;
    worker = await T.createWorker(o.fallbackLang, T.OEM.LSTM_ONLY, extra);
    model = o.fallbackLang;
  }

  await worker.setParameters({
    tessedit_pageseg_mode: T.PSM.SINGLE_BLOCK,
    tessedit_char_whitelist: MRZ_CHARS,
    user_defined_dpi: '300',
    // The MRZ is not made of words: dictionaries only bias the model.
    load_system_dawg: '0',
    load_freq_dawg: '0',
  } as Parameters<Worker['setParameters']>[0]);

  return {
    model,
    async recognize(image) {
      const { data } = await worker.recognize(image as never);
      return data.text ?? '';
    },
    async terminate() {
      await worker.terminate();
    },
  };
}
