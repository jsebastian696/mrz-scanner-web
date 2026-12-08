import { openMrzScanner } from './ui/modal';
import { fillForm } from './ui/fill';
import type { Locale } from './ui/messages';

// Lets the module be imported during SSR without crashing (it registers nothing there).
const Base = (typeof HTMLElement !== 'undefined' ? HTMLElement : class {}) as typeof HTMLElement;

/**
 * `<mrz-scanner-button>` — a drop-in button that opens the camera scanner.
 *
 * Attributes:
 *  - `locale`        `es` | `en` | `pt` (default: browser language)
 *  - `document`      `card` (default) | `passport`
 *  - `fill`          CSS selector of a form whose `[data-mrz]` fields get filled
 *  - `timeout`       milliseconds before giving up (default 30000)
 *  - `no-upload`     hide the "upload photo" fallback
 *  - `debug`         show the raw OCR text
 *  - `accent`        frame color
 *
 * Events (all bubble and cross shadow roots):
 *  - `mrz-scan`    detail: `MrzResult`
 *  - `mrz-cancel`
 *  - `mrz-manual`  detail: `{ error?: string }`
 *
 * The button text comes from the element content: `<mrz-scanner-button>Scan ID</mrz-scanner-button>`.
 */
export class MrzScannerButton extends Base {
  static readonly tag = 'mrz-scanner-button';
  private busy = false;

  connectedCallback(): void {
    if (this.shadowRoot) return;
    const shadow = this.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <style>
        :host{display:inline-block}
        button{font:inherit;cursor:pointer;display:inline-flex;align-items:center;gap:.5em;
          padding:var(--mrz-button-padding,.6em 1.1em);border-radius:var(--mrz-button-radius,8px);
          border:var(--mrz-button-border,0);background:var(--mrz-button-bg,#111);color:var(--mrz-button-color,#fff)}
        button:disabled{opacity:.5;cursor:not-allowed}
        svg{width:1.15em;height:1.15em}
      </style>
      <button type="button" part="button">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/>
          <path d="M7 14h10M7 17h7"/>
        </svg>
        <slot>Scan ID</slot>
      </button>`;
    shadow.querySelector('button')!.addEventListener('click', () => void this.open());
  }

  /** Opens the scanner programmatically. */
  async open(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const button = this.shadowRoot?.querySelector('button');
    if (button) button.disabled = true;
    try {
      const timeout = Number(this.getAttribute('timeout'));
      const outcome = await openMrzScanner({
        locale: (this.getAttribute('locale') as Locale | null) ?? undefined,
        document: this.getAttribute('document') === 'passport' ? 'passport' : 'card',
        timeoutMs: Number.isFinite(timeout) && timeout > 0 ? timeout : undefined,
        allowUpload: !this.hasAttribute('no-upload'),
        debug: this.hasAttribute('debug'),
        accentColor: this.getAttribute('accent') ?? undefined,
      });
      const init = { bubbles: true, composed: true } as const;
      if (outcome.status === 'success') {
        const target = this.getAttribute('fill');
        if (target) fillForm(target, outcome.result);
        this.dispatchEvent(new CustomEvent('mrz-scan', { ...init, detail: outcome.result }));
      } else if (outcome.status === 'manual') {
        this.dispatchEvent(new CustomEvent('mrz-manual', { ...init, detail: { error: outcome.error } }));
      } else {
        this.dispatchEvent(new CustomEvent('mrz-cancel', init));
      }
    } finally {
      this.busy = false;
      if (button) button.disabled = false;
    }
  }
}

if (typeof customElements !== 'undefined' && !customElements.get(MrzScannerButton.tag)) {
  customElements.define(MrzScannerButton.tag, MrzScannerButton);
}

declare global {
  interface HTMLElementTagNameMap {
    'mrz-scanner-button': MrzScannerButton;
  }
}
