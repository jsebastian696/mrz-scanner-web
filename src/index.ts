// Types
export type { MrzResult, MrzFormat, MrzSex, CropRect } from './types';

// Pure decoding (works in Node too)
export { decodeMrz, tryDecodeMrz, mrzDateToIso, MrzDecodeError } from './core/decode';
export type { MrzAttempt } from './core/decode';
export { sanitizeMrzText, looksLikeMrzLine, MrzVotes, MRZ_CHARS, MRZ_SHAPES } from './core/voting';
export type { MrzCandidate } from './core/voting';
export { preprocessForOcr, toGrayscaleHistogram, otsuThreshold, binarize, coverCropToFrame } from './core/image';

// Browser: camera, OCR, still images
export { MrzScanner, DEFAULT_CROP } from './core/scanner';
export type { MrzScannerOptions, ScanProgress } from './core/scanner';
export { createMrzOcr, DEFAULT_OCR } from './core/ocr';
export type { MrzOcr, OcrOptions } from './core/ocr';
export { scanImage } from './core/scan-image';
export type { ScanImageOptions } from './core/scan-image';
export { isCameraSupported, normalizeCameraError, ScanError } from './core/support';
export type { CameraErrorCode, ScanErrorCode } from './core/support';

// Ready-made UI
export { openMrzScanner } from './ui/modal';
export type { OpenMrzScannerOptions, ScannerOutcome } from './ui/modal';
export { fillForm } from './ui/fill';
export { MESSAGES, detectLocale } from './ui/messages';
export type { Locale, ScannerMessages } from './ui/messages';
