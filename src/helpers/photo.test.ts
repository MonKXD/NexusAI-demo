import { describe, expect, it } from 'vitest';
import { PHOTO_MAX_CHARS, PHOTO_PREFIX, isHelperPhoto, squareCrop } from './photo';

describe('helper photo', () => {
  it('accepts a small JPEG data URL and refuses everything else', () => {
    expect(isHelperPhoto(`${PHOTO_PREFIX}AAAA`)).toBe(true);
    for (const bad of ['', 'data:image/png;base64,AAAA', `${PHOTO_PREFIX}`, `${PHOTO_PREFIX}AA AA`, `${PHOTO_PREFIX}<script>`, `${PHOTO_PREFIX}${'A'.repeat(PHOTO_MAX_CHARS)}`, 5, null, undefined]) expect(isHelperPhoto(bad), String(bad).slice(0, 30)).toBe(false);
  });
  it('cuts the centred square and never enlarges a small picture', () => {
    expect(squareCrop(1000, 600)).toEqual({ sx: 200, sy: 0, side: 600, out: 240 });
    expect(squareCrop(600, 1000)).toEqual({ sx: 0, sy: 200, side: 600, out: 240 });
    expect(squareCrop(100, 100)).toEqual({ sx: 0, sy: 0, side: 100, out: 100 });
    expect(squareCrop(0, 50)).toEqual({ sx: 0, sy: 0, side: 0, out: 0 });
  });
});
