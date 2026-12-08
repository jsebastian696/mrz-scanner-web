/** Normalized camera error codes. */
export type CameraErrorCode =
  | 'unsupported' // the browser has no camera API
  | 'insecure-context' // camera needs https (or localhost)
  | 'not-allowed' // the user denied permission
  | 'not-found' // no camera on this device
  | 'in-use' // another app holds the camera
  | 'aborted' // cancelled
  | 'unknown';

/** Every error a scan can end with. */
export type ScanErrorCode = CameraErrorCode | 'timeout' | 'ocr-load-failed' | 'no-mrz';

/** `true` when the browser exposes `getUserMedia`. */
export function isCameraSupported(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
}

/** Maps any `getUserMedia` error to a `CameraErrorCode`. */
export function normalizeCameraError(e: unknown): CameraErrorCode {
  if (typeof window !== 'undefined' && window.isSecureContext === false) {
    return 'insecure-context';
  }
  const name = e && typeof e === 'object' && 'name' in e ? String((e as { name: unknown }).name) : '';
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'not-allowed';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'not-found';
    case 'NotReadableError':
    case 'TrackStartError':
      return 'in-use';
    case 'AbortError':
      return 'aborted';
    default:
      return 'unknown';
  }
}

/** Typed error so callers can branch on `code` without parsing strings. */
export class ScanError extends Error {
  readonly code: ScanErrorCode;
  constructor(code: ScanErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'ScanError';
    this.code = code;
  }
}
