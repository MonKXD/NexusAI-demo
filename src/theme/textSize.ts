export type TextSize = 'normal' | 'large' | 'xlarge';
export const TEXT_SIZES: { id: TextSize; label: string }[] = [
  { id: 'normal', label: 'Normal' },
  { id: 'large', label: 'Large' },
  { id: 'xlarge', label: 'Extra large' },
];
export const TEXT_KEY = 'nexus.textsize';
export const isTextSize = (v: unknown): v is TextSize => TEXT_SIZES.some((s) => s.id === v);

export function readTextSize(): TextSize {
  try { const v = localStorage.getItem(TEXT_KEY); return isTextSize(v) ? v : 'normal'; } catch { return 'normal'; }
}
/** Sets the page-wide size (CSS reads data-text) and remembers it on this device. */
export const TEXT_EVENT = 'nexus:textsize';
export function applyTextSize(size: TextSize, save = false) {
  document.documentElement.setAttribute('data-text', size);
  window.dispatchEvent(new Event(TEXT_EVENT));
  if (save) { try { localStorage.setItem(TEXT_KEY, size); } catch { /* not saved */ } }
}
