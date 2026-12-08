import type { CropRect, MrzFormat, MrzResult } from '../types';
import { tryDecodeMrz } from './decode';
import { coverCropToFrame, preprocessForOcr } from './image';
import { createMrzOcr, type MrzOcr, type OcrOptions } from './ocr';
import { ScanError, isCameraSupported, normalizeCameraError } from './support';
import { MrzVotes, sanitizeMrzText } from './voting';

/** Live diagnostics emitted after every OCR attempt. */
export interface ScanProgress {
  /** Frames accumulated for the consensus. */
  attempts: number;
  /** What the OCR read in the last frame (cleaned when possible). */
  lastText: string;
  /** Current consensus lines. */
  consensus: string[];
  /** Short machine-friendly status. */
  status: 'loading-ocr' | 'no-mrz' | 'reading' | 'checking' | 'accepted';
  /** OCR model in use. */
  model: string;
}

export interface MrzScannerOptions {
  /** The `<video>` element that shows the camera. */
  video: HTMLVideoElement;
  /**
   * Area to read, as fractions of the video element's visible box. A function
   * is called every frame, so it can follow layout changes. Default: a band in
   * the lower-middle part of the frame.
   */
  crop?: CropRect | (() => CropRect | null);
  /** Only accept this MRZ layout (`TD1` ID cards, `TD3` passports…). */
  format?: MrzFormat;
  /** Give up after this many ms. `0` disables the timeout. Default 30 000. */
  timeoutMs?: number;
  /**
   * Accept a reading once document number + birth date check digits validate
   * and at least this many frames agreed, even if other check digits still
   * fail. Default 8. Set to `Infinity` to require a fully valid MRZ.
   */
  minVotes?: number;
  /** Camera constraints. Default: rear camera, 1920×1080 ideal. */
  constraints?: MediaTrackConstraints;
  /** OCR model options. */
  ocr?: OcrOptions;
  /** Called after each OCR attempt — handy for a debug overlay. */
  onProgress?: (p: ScanProgress) => void;
}

export const DEFAULT_CROP: CropRect = { x: 0.08, y: 0.38, w: 0.84, h: 0.24 };

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// Only one camera stream at a time across every scanner on the page.
let activeStream: MediaStream | null = null;

/**
 * Framework-agnostic camera MRZ scanner. Bring your own `<video>` and UI, or
 * use `openMrzScanner()` for a ready-made modal.
 *
 * ```ts
 * const scanner = new MrzScanner({ video });
 * const result = await scanner.start(); // resolves with the MRZ, rejects with ScanError
 * ```
 */
export class MrzScanner {
  private readonly opts: MrzScannerOptions;
  private stream: MediaStream | null = null;
  private ocr: MrzOcr | null = null;
  private running = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private votes = new MrzVotes();
  private settle: { resolve: (r: MrzResult) => void; reject: (e: ScanError) => void } | null = null;
  private torch = false;
  /** Increments on every start/finish so stale async work can tell it is outdated. */
  private session = 0;

  constructor(options: MrzScannerOptions) {
    this.opts = options;
  }

  /** `true` while the camera is open and frames are being read. */
  get scanning(): boolean {
    return this.running;
  }

  /** `true` when the active camera exposes a controllable flashlight. */
  get torchAvailable(): boolean {
    const track = this.stream?.getVideoTracks()[0];
    if (!track || typeof track.getCapabilities !== 'function') return false;
    return Boolean((track.getCapabilities() as { torch?: boolean }).torch);
  }

  /** Opens the camera and reads until a trustworthy MRZ shows up. */
  start(): Promise<MrzResult> {
    if (this.running) return Promise.reject(new ScanError('aborted', 'Scanner already running'));
    return new Promise<MrzResult>((resolve, reject) => {
      this.settle = { resolve, reject };
      void this.boot(++this.session);
    });
  }

  /** Stops the camera and the OCR. A pending `start()` rejects with `aborted`. */
  stop(): void {
    this.finish(new ScanError('aborted'));
  }

  /** Toggles the flashlight, when available. Returns the new state. */
  async toggleTorch(): Promise<boolean> {
    const track = this.stream?.getVideoTracks()[0];
    if (!track) return false;
    const next = !this.torch;
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      this.torch = next;
    } catch {
      /* not supported */
    }
    return this.torch;
  }

  private async boot(id: number): Promise<void> {
    const stale = () => id !== this.session;
    if (!isCameraSupported()) {
      this.finish(new ScanError(normalizeCameraError(null) === 'insecure-context' ? 'insecure-context' : 'unsupported'));
      return;
    }
    if (activeStream) {
      activeStream.getTracks().forEach((t) => t.stop());
      activeStream = null;
    }
    this.votes.reset();
    this.running = true;

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: this.opts.constraints ?? {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
    } catch (e) {
      if (!stale()) this.finish(new ScanError(normalizeCameraError(e)));
      return;
    }
    if (stale()) {
      // stop() was called while the permission prompt was open.
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    this.stream = stream;
    activeStream = this.stream;

    const video = this.opts.video;
    video.setAttribute('playsinline', '');
    video.muted = true;
    video.srcObject = this.stream;
    try {
      await video.play();
    } catch {
      /* autoplay rules; the `autoplay` attribute usually covers it */
    }
    if (stale()) return;

    const timeout = this.opts.timeoutMs ?? 30_000;
    if (timeout > 0) this.timer = setTimeout(() => !stale() && this.finish(new ScanError('timeout')), timeout);

    this.emit({ attempts: 0, lastText: '', consensus: [], status: 'loading-ocr', model: '' });
    let ocr: MrzOcr;
    try {
      ocr = await createMrzOcr(this.opts.ocr);
    } catch (e) {
      if (!stale()) this.finish(new ScanError('ocr-load-failed', e instanceof Error ? e.message : undefined));
      return;
    }
    if (stale()) {
      void ocr.terminate();
      return;
    }
    this.ocr = ocr;
    void this.loop(id);
  }

  private async loop(id: number): Promise<void> {
    const video = this.opts.video;
    while (this.running && id === this.session) {
      if (!video.videoWidth) {
        await sleep(120);
        continue;
      }
      const result = await this.pass(video);
      if (id !== this.session) return;
      if (result) {
        this.finish(result);
        return;
      }
    }
  }

  private cropRect(): CropRect {
    const c = this.opts.crop;
    return (typeof c === 'function' ? c() : c) ?? DEFAULT_CROP;
  }

  private capture(video: HTMLVideoElement): HTMLCanvasElement | null {
    const { sx, sy, sw, sh } = coverCropToFrame(
      this.cropRect(),
      { width: video.videoWidth, height: video.videoHeight },
      { width: video.clientWidth, height: video.clientHeight },
    );
    if (sw < 8 || sh < 8) return null;
    const scale = 2; // MRZ glyphs are small: upscale before OCR.
    const canvas = (this.canvas ??= document.createElement('canvas'));
    canvas.width = Math.round(sw * scale);
    canvas.height = Math.round(sh * scale);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    preprocessForOcr(img.data);
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  private async pass(video: HTMLVideoElement): Promise<MrzResult | null> {
    const ocr = this.ocr;
    if (!ocr) return null;
    const canvas = this.capture(video);
    if (!canvas) {
      await sleep(60);
      return null;
    }
    let text = '';
    try {
      text = await ocr.recognize(canvas);
    } catch {
      return null;
    }
    if (!this.running) return null;

    const candidate = sanitizeMrzText(text, this.opts.format);
    let accepted: MrzResult | null = null;
    let status: ScanProgress['status'] = candidate ? 'reading' : 'no-mrz';

    if (candidate) {
      const single = tryDecodeMrz(candidate.lines);
      if (single?.valid) accepted = single.data;
      else this.votes.add(candidate);
    }

    const cons = this.votes.consensus();
    const count = this.votes.count();
    if (!accepted && cons) {
      const attempt = tryDecodeMrz(cons.lines);
      const minVotes = this.opts.minVotes ?? 8;
      if (attempt && (attempt.valid || (attempt.keyValid && count >= minVotes))) {
        accepted = attempt.data;
      } else if (attempt) {
        status = 'checking';
      }
      // Don't let a polluted consensus stick forever.
      if (count > 20) this.votes.reset();
    }
    if (accepted) status = 'accepted';

    this.emit({
      attempts: count,
      lastText: (candidate ? candidate.lines.join('\n') : text).slice(0, 160),
      consensus: cons?.lines ?? [],
      status,
      model: ocr.model,
    });
    return accepted;
  }

  private emit(p: ScanProgress): void {
    try {
      this.opts.onProgress?.(p);
    } catch {
      /* never let a UI callback break the loop */
    }
  }

  private finish(outcome: MrzResult | ScanError): void {
    this.session++;
    this.running = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      if (activeStream === this.stream) activeStream = null;
      this.stream = null;
    }
    if (this.opts.video.srcObject) this.opts.video.srcObject = null;
    const ocr = this.ocr;
    this.ocr = null;
    if (ocr) void ocr.terminate();
    this.torch = false;

    const settle = this.settle;
    this.settle = null;
    if (!settle) return;
    if (outcome instanceof ScanError) settle.reject(outcome);
    else settle.resolve(outcome);
  }
}
