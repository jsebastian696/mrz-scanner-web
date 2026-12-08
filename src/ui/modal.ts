import { scanImage } from '../core/scan-image';
import { MrzScanner, type ScanProgress } from '../core/scanner';
import { ScanError, type ScanErrorCode } from '../core/support';
import type { OcrOptions } from '../core/ocr';
import type { CropRect, MrzFormat, MrzResult } from '../types';
import { resolveMessages, type Locale, type ScannerMessages } from './messages';

export interface OpenMrzScannerOptions {
  /** `card` (ID-1, e.g. ID cards — default) or `passport` (ID-3 data page). */
  document?: 'card' | 'passport';
  /** Built-in language: `es`, `en` or `pt`. Default: the browser language. */
  locale?: Locale;
  /** Override any text. */
  messages?: Partial<ScannerMessages>;
  /** Give up after this many ms. Default 30 000. */
  timeoutMs?: number;
  /** Show the "Upload photo" button. Default `true`. */
  allowUpload?: boolean;
  /** Show the raw OCR text (useful while integrating). Default `false`. */
  debug?: boolean;
  /** Frame color. Default `#2dc8ff`. */
  accentColor?: string;
  /** CSS z-index of the overlay. Default 2147483000. */
  zIndex?: number;
  /** OCR model options. */
  ocr?: OcrOptions;
  /** Called with every OCR attempt. */
  onProgress?: (p: ScanProgress) => void;
}

/** What the modal resolves with. */
export type ScannerOutcome =
  | { status: 'success'; result: MrzResult }
  | { status: 'cancelled' }
  | { status: 'manual'; error?: ScanErrorCode };

const CSS = (accent: string, z: number) => `
:host{all:initial}
*{box-sizing:border-box;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.root{position:fixed;inset:0;background:#000;z-index:${z};overflow:hidden;color:#fff}
video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#000}
.stage{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none}
.doc{position:relative;border:2px dashed rgba(255,255,255,.75);border-radius:14px;box-shadow:0 0 0 100vmax rgba(0,0,0,.6)}
.doc.card{width:min(90vw,calc(62vh*1.585));aspect-ratio:1.585/1}
.doc.passport{width:min(90vw,calc(62vh*1.42));aspect-ratio:1.42/1}
.doc>.label{position:absolute;top:-24px;left:2px;font-size:12px;font-weight:600;opacity:.9}
.mrz{position:absolute;left:4%;width:92%;border:2px solid ${accent};border-radius:8px;background:color-mix(in srgb,${accent} 8%,transparent)}
.card .mrz{bottom:4%;height:27%}
.passport .mrz{bottom:3%;height:19%}
.mrz>.label{position:absolute;bottom:-18px;left:2px;color:${accent};font-size:11px;font-weight:700;white-space:nowrap}
.mrz::after{content:"";position:absolute;left:0;right:0;height:2px;background:${accent};opacity:.7;animation:sweep 1.8s ease-in-out infinite}
@keyframes sweep{0%,100%{top:8%}50%{top:88%}}
@media (prefers-reduced-motion:reduce){.mrz::after{animation:none;display:none}}
.top{position:absolute;top:4%;left:0;right:0;text-align:center;padding:0 24px}
h2{margin:0 0 4px;font-size:20px;font-weight:700}
p{margin:0;font-size:13px;opacity:.75}
.status{margin-top:10px;font-size:13px;font-weight:600;min-height:18px}
.status::before{content:"";display:inline-block;width:10px;height:10px;margin-right:8px;border:2px solid #fff;border-right-color:transparent;border-radius:50%;animation:spin .8s linear infinite;vertical-align:-1px}
.status:empty::before{display:none}
@keyframes spin{to{transform:rotate(360deg)}}
.bar{position:absolute;bottom:6%;left:0;right:0;display:flex;gap:10px;justify-content:center;flex-wrap:wrap;padding:0 16px}
button{font:inherit;font-size:14px;font-weight:600;border:0;border-radius:999px;padding:10px 18px;cursor:pointer;background:rgba(255,255,255,.92);color:#111}
button:focus-visible{outline:3px solid ${accent};outline-offset:2px}
button.ghost{background:rgba(255,255,255,.16);color:#fff}
.x{position:absolute;top:14px;right:14px;width:40px;height:40px;padding:0;font-size:20px;line-height:40px;background:rgba(255,255,255,.16);color:#fff}
.err{position:absolute;top:24%;left:50%;transform:translateX(-50%);width:min(92vw,440px);background:#fff;color:#111;border-radius:14px;padding:16px;box-shadow:0 10px 40px rgba(0,0,0,.4)}
.err .msg{margin-bottom:12px;font-size:14px;line-height:1.4}
.err .row{display:flex;gap:8px;flex-wrap:wrap}
.err button{background:#111;color:#fff}
.err button.ghost{background:#eee;color:#111}
.debug{position:absolute;left:10px;bottom:10px;max-width:min(94vw,560px);font:10px/1.4 ui-monospace,monospace;background:rgba(0,0,0,.8);border-radius:8px;padding:6px 10px;white-space:pre-wrap;word-break:break-all;color:#9effa0}
[hidden]{display:none!important}
`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, text?: string) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * Opens a full-screen camera overlay, reads the MRZ and resolves with the
 * outcome. Works in any web page — no framework needed.
 *
 * ```ts
 * const outcome = await openMrzScanner({ locale: 'es' });
 * if (outcome.status === 'success') form.idNumber.value = outcome.result.idNumber;
 * ```
 */
export function openMrzScanner(options: OpenMrzScannerOptions = {}): Promise<ScannerOutcome> {
  const t = resolveMessages(options.locale, options.messages);
  const kind = options.document ?? 'card';
  const format: MrzFormat | undefined = kind === 'passport' ? 'TD3' : undefined;
  const accent = options.accentColor ?? '#2dc8ff';

  const host = el('div', { 'data-mrz-scanner': '' });
  const shadow = host.attachShadow({ mode: 'open' });
  const style = el('style', {}, CSS(accent, options.zIndex ?? 2147483000));

  const root = el('div', { class: 'root', role: 'dialog', 'aria-modal': 'true', 'aria-label': t.title });
  const video = el('video', { autoplay: '', playsinline: '', muted: '' });
  const stage = el('div', { class: 'stage' });
  const doc = el('div', { class: `doc ${kind}` });
  const mrz = el('div', { class: 'mrz' });
  mrz.append(el('span', { class: 'label' }, t.mrzFrame));
  doc.append(el('span', { class: 'label' }, kind === 'passport' ? t.passportFrame : t.cardFrame), mrz);
  stage.append(doc);

  const top = el('div', { class: 'top' });
  const status = el('div', { class: 'status', role: 'status', 'aria-live': 'polite' }, t.loadingOcr);
  top.append(el('h2', {}, t.title), el('p', {}, t.subtitle), status);

  const close = el('button', { class: 'x', type: 'button', 'aria-label': t.close }, '×');
  const bar = el('div', { class: 'bar' });
  const torch = el('button', { type: 'button', hidden: '' }, t.torch);
  const upload = el('button', { type: 'button', class: 'ghost' }, t.upload);
  const cancel = el('button', { type: 'button', class: 'ghost' }, t.cancel);
  const file = el('input', { type: 'file', accept: 'image/*', hidden: '' });
  if (options.allowUpload === false) upload.hidden = true;
  bar.append(torch, upload, cancel, file);

  const err = el('div', { class: 'err', role: 'alert', hidden: '' });
  const errMsg = el('div', { class: 'msg' });
  const errRow = el('div', { class: 'row' });
  const retry = el('button', { type: 'button' }, t.retry);
  const manual = el('button', { type: 'button', class: 'ghost' }, t.manual);
  errRow.append(retry, manual);
  err.append(errMsg, errRow);

  const debug = el('div', { class: 'debug', hidden: '' });

  root.append(video, stage, top, close, bar, err, debug);
  shadow.append(style, root);
  document.body.append(host);

  const previousFocus = document.activeElement as HTMLElement | null;
  const prevOverflow = document.documentElement.style.overflow;
  document.documentElement.style.overflow = 'hidden';

  return new Promise<ScannerOutcome>((resolve) => {
    let done = false;
    let lastError: ScanErrorCode | undefined;

    const crop = (): CropRect | null => {
      const r = root.getBoundingClientRect();
      const m = mrz.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      return { x: (m.left - r.left) / r.width, y: (m.top - r.top) / r.height, w: m.width / r.width, h: m.height / r.height };
    };

    const scanner = new MrzScanner({
      video,
      crop,
      format,
      timeoutMs: options.timeoutMs,
      ocr: options.ocr,
      onProgress: (p) => {
        status.textContent = p.status === 'loading-ocr' ? t.loadingOcr : t.searching;
        torch.hidden = !scanner.torchAvailable;
        if (options.debug) {
          debug.hidden = false;
          debug.textContent = `${p.model || 'OCR'} · ${p.status} · ${p.attempts}\n${p.lastText}\n—\n${p.consensus.join('\n')}`;
        }
        options.onProgress?.(p);
      },
    });

    const showError = (code: ScanErrorCode) => {
      lastError = code;
      const msg = t.errors[code];
      if (!msg) return;
      status.textContent = '';
      errMsg.textContent = msg;
      err.hidden = false;
      retry.focus();
    };

    const end = (outcome: ScannerOutcome) => {
      if (done) return;
      done = true;
      scanner.stop();
      document.removeEventListener('keydown', onKey, true);
      document.documentElement.style.overflow = prevOverflow;
      host.remove();
      previousFocus?.focus?.();
      resolve(outcome);
    };

    const run = () => {
      err.hidden = true;
      status.textContent = t.loadingOcr;
      scanner.start().then(
        (result) => end({ status: 'success', result }),
        (e: unknown) => {
          if (done) return;
          const code = e instanceof ScanError ? e.code : 'unknown';
          if (code !== 'aborted') showError(code);
        },
      );
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        end({ status: 'cancelled' });
      }
    };
    document.addEventListener('keydown', onKey, true);

    close.addEventListener('click', () => end({ status: 'cancelled' }));
    cancel.addEventListener('click', () => end({ status: 'cancelled' }));
    manual.addEventListener('click', () => end({ status: 'manual', error: lastError }));
    retry.addEventListener('click', run);
    torch.addEventListener('click', () => void scanner.toggleTorch());
    upload.addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
      const picked = file.files?.[0];
      file.value = '';
      if (!picked) return;
      scanner.stop();
      err.hidden = true;
      status.textContent = t.reading;
      try {
        const result = await scanImage(picked, { format, ocr: options.ocr });
        end({ status: 'success', result });
      } catch (e) {
        if (!done) showError(e instanceof ScanError ? e.code : 'no-mrz');
      }
    });

    cancel.focus();
    run();
  });
}
