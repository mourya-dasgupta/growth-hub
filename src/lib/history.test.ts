import { describe, expect, it } from 'vitest';
import { lastDays, streak, streakText } from './history';

const T = '2026-12-08';
const logged = (dates: string[]) => (d: string) => dates.includes(d);

describe('streak', () => {
  it('counts back from today when today is logged', () => {
    expect(streak(T, logged(['2026-12-08', '2026-12-07', '2026-12-06', '2026-12-04']), null)).toEqual({ days: 3, atLeast: false });
  });
  it('counts back from yesterday while today is not logged yet', () => {
    expect(streak(T, logged(['2026-12-07', '2026-12-06']), null)).toEqual({ days: 2, atLeast: false });
  });
  it('is zero when yesterday was missed', () => {
    expect(streak(T, logged(['2026-12-06']), null).days).toBe(0);
  });
  it('is open-ended at the edge of known data', () => {
    expect(streak(T, logged(['2026-12-08', '2026-12-07', '2026-12-06']), '2026-12-07')).toEqual({ days: 2, atLeast: true });
  });
  it('reads naturally', () => {
    expect(streakText({ days: 5, atLeast: false })).toBe('Logged 5 days in a row');
    expect(streakText({ days: 1, atLeast: false })).toBe('Logged 1 day in a row');
    expect(streakText({ days: 35, atLeast: true })).toBe('Logged 35+ days in a row');
  });
});

describe('lastDays', () => {
  it('lists 30 days newest first', () => {
    const d = lastDays(T);
    expect(d).toHaveLength(30);
    expect(d[0]).toBe(T);
    expect(d[29]).toBe('2026-11-09');
  });
});
