import { describe, expect, it } from 'vitest';
import { canApplySilently } from './updatePolicy';

describe('applying an update', () => {
  it('happens on a cold start, before any tap', () => {
    expect(canApplySilently(3_000, 0, false, false)).toBe(true);
  });
  it('never happens mid-edit or after the owner has started tapping', () => {
    expect(canApplySilently(3_000, 0, true, false)).toBe(false);
    expect(canApplySilently(3_000, 0, false, true)).toBe(false);
    expect(canApplySilently(60_000, 0, false, false)).toBe(false);
  });
});
