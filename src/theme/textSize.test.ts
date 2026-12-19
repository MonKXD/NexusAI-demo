import { afterEach, describe, expect, it } from 'vitest';
import { TEXT_KEY, applyTextSize, readTextSize } from './textSize';

afterEach(() => { localStorage.clear(); document.documentElement.removeAttribute('data-text'); });

describe('text size', () => {
  it('starts normal, saves a choice, and sets the page attribute', () => {
    expect(readTextSize()).toBe('normal');
    applyTextSize('large', true);
    expect(document.documentElement.getAttribute('data-text')).toBe('large');
    expect(readTextSize()).toBe('large');
  });
  it('ignores a bad saved value', () => {
    localStorage.setItem(TEXT_KEY, 'huge');
    expect(readTextSize()).toBe('normal');
  });
});
