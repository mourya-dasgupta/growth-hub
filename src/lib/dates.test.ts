import { afterEach, describe, expect, it, vi } from 'vitest';
import { addDays, daysBetween, isDateString, localDate, minutesToTime, relativeTag, shortDate, timeToMinutes, weekday } from './dates';

describe('local dates', () => {
  afterEach(() => vi.useRealTimers());

  it('runs these tests in IST', () => {
    expect(new Date(2026, 11, 8).getTimezoneOffset()).toBe(-330);
  });

  it('uses the local calendar date at 00:30 IST, where toISOString() would give yesterday', () => {
    const d = new Date(2026, 11, 9, 0, 30); // 9 Dec 2026, 00:30 local (IST) = 8 Dec 19:00 UTC
    expect(localDate(d)).toBe('2026-12-09');
    // eslint-disable-next-line no-restricted-syntax -- demonstrating the bug this guards against
    expect(d.toISOString().slice(0, 10)).toBe('2026-12-08');
  });

  it('defaults to now', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 8, 23, 59));
    expect(localDate()).toBe('2026-12-08');
  });

  it('adds days across month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(daysBetween('2026-12-01', '2026-12-08')).toBe(7);
  });

  it('validates date strings', () => {
    expect(isDateString('2026-12-08')).toBe(true);
    expect(isDateString('2026-02-30')).toBe(false);
    expect(isDateString('8 Dec')).toBe(false);
  });

  it('names weekdays and formats short dates', () => {
    expect(weekday('2026-12-08')).toBe('Tuesday');
    expect(shortDate('2026-12-08', '2026-12-08')).toBe('8 Dec');
    expect(shortDate('2025-12-08', '2026-12-08')).toBe('8 Dec 2025');
  });

  it('tags today, yesterday and tomorrow', () => {
    expect(relativeTag('2026-12-08', '2026-12-08')).toBe('today');
    expect(relativeTag('2026-12-07', '2026-12-08')).toBe('yesterday');
    expect(relativeTag('2026-12-09', '2026-12-08')).toBe('tomorrow');
    expect(relativeTag('2026-12-01', '2026-12-08')).toBe('other');
    expect(relativeTag('2027-01-01', '2026-12-31')).toBe('tomorrow');
  });

  it('converts clock times', () => {
    expect(timeToMinutes('06:50')).toBe(410);
    expect(minutesToTime(410)).toBe('06:50');
    expect(minutesToTime(1440 + 15)).toBe('00:15');
    expect(minutesToTime(-15)).toBe('23:45');
  });
});
