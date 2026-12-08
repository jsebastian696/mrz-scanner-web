import type { MrzResult } from '../types';

/**
 * Fills every `[data-mrz="<field>"]` element inside `root` with the matching
 * value of `result`, and fires `input` + `change` so frameworks notice.
 *
 * ```html
 * <form id="signup">
 *   <input name="doc"   data-mrz="idNumber">
 *   <input name="name"  data-mrz="givenNames">
 *   <input name="birth" data-mrz="birthDate" type="date">
 * </form>
 * ```
 *
 * @returns how many fields were filled.
 */
export function fillForm(root: ParentNode | string, result: MrzResult): number {
  const scope = typeof root === 'string' ? document.querySelector(root) : root;
  if (!scope) return 0;
  let n = 0;
  scope.querySelectorAll<HTMLElement>('[data-mrz]').forEach((node) => {
    const key = node.getAttribute('data-mrz') as keyof MrzResult;
    const raw = result[key];
    if (raw === undefined || typeof raw === 'object') return;
    const value = String(raw);
    if (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement || node instanceof HTMLSelectElement) {
      node.value = value;
      node.dispatchEvent(new Event('input', { bubbles: true }));
      node.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      node.textContent = value;
    }
    n++;
  });
  return n;
}
