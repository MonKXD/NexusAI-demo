import { describe, expect, it } from 'vitest';
import { coverKind } from './defaultCover';

describe('coverKind', () => {
  it('picks a sample image by amenity name', () => {
    expect(coverKind('Sky Swimming Pool')).toBe('pool');
    expect(coverKind('Olympic Gymnasium')).toBe('gym');
    expect(coverKind('Tennis Court')).toBe('tennis');
    expect(coverKind('Community Hall')).toBe('hall');
    expect(coverKind('The Clubhouse')).toBe('clubhouse');
    expect(coverKind('Rooftop terrace')).toBe('lounge');
  });
});
