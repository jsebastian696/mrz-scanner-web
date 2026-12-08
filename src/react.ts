import { useCallback, useEffect, useRef, useState } from 'react';
import { openMrzScanner, type OpenMrzScannerOptions, type ScannerOutcome } from './ui/modal';
import type { MrzResult } from './types';

export type { ScannerOutcome, OpenMrzScannerOptions } from './ui/modal';
export type { MrzResult } from './types';

export interface UseMrzScannerResult {
  /** Opens the scanner modal and resolves with the outcome. */
  scan: (override?: OpenMrzScannerOptions) => Promise<ScannerOutcome>;
  /** `true` while the modal is open. */
  isOpen: boolean;
  /** Last successful reading, if any. */
  result: MrzResult | null;
}

/**
 * React hook around the ready-made modal.
 *
 * ```tsx
 * const { scan } = useMrzScanner({ locale: 'es' });
 * <button onClick={async () => {
 *   const o = await scan();
 *   if (o.status === 'success') setDoc(o.result.idNumber);
 * }}>Escanear</button>
 * ```
 */
export function useMrzScanner(options: OpenMrzScannerOptions = {}): UseMrzScannerResult {
  const [isOpen, setOpen] = useState(false);
  const [result, setResult] = useState<MrzResult | null>(null);
  const optsRef = useRef(options);
  const mounted = useRef(true);
  optsRef.current = options;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const scan = useCallback(async (override?: OpenMrzScannerOptions) => {
    setOpen(true);
    try {
      const outcome = await openMrzScanner({ ...optsRef.current, ...override });
      if (mounted.current && outcome.status === 'success') setResult(outcome.result);
      return outcome;
    } finally {
      if (mounted.current) setOpen(false);
    }
  }, []);

  return { scan, isOpen, result };
}
