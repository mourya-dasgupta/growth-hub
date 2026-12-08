import { describe, expect, it } from 'vitest';
import type { DayRow } from '../types';
import { lastNumber, medianTime, suggestTime } from './suggest';

const row = (log_date: string, data: DayRow['data']): DayRow => ({
  log_date,
  day_type: 'WFH',
  data,
  score: 0,
  score_breakdown: [],
});

describe('medianTime', () => {
  it('takes the middle value', () => {
    expect(medianTime(['06:30', '07:10', '06:50'])).toBe('06:50');
  });
  it('averages the middle two of an even count', () => {
    expect(medianTime(['06:30', '07:00'])).toBe('06:45');
  });
  it('handles bedtimes either side of midnight', () => {
    expect(medianTime(['23:40', '00:20', '23:50'])).toBe('23:50');
    expect(medianTime(['23:30', '00:30'])).toBe('00:00');
    expect(medianTime(['23:50', '00:10', '00:20'])).toBe('00:10');
  });
  it('ignores junk and returns null for nothing', () => {
    expect(medianTime([])).toBeNull();
    expect(medianTime(['nope', '25:00'])).toBeNull();
  });
});

describe('suggestTime', () => {
  it('falls back to 23:00 and 06:30 with no history', () => {
    expect(suggestTime('sleep_time', [], '2026-12-08')).toBe('23:00');
    expect(suggestTime('wake_time', [], '2026-12-08')).toBe('06:30');
    expect(suggestTime('other_time', [], '2026-12-08')).toBeNull();
  });

  it('uses only the last 14 logged days before the date', () => {
    const rows: DayRow[] = [];
    // 14 recent days at 06:00, and older days at 09:00 that must be ignored.
    for (let d = 1; d <= 14; d++) rows.push(row(`2026-11-${String(30 - d).padStart(2, '0')}`, { wake_time: '06:00' }));
    for (let d = 1; d <= 10; d++) rows.push(row(`2026-10-${String(d).padStart(2, '0')}`, { wake_time: '09:00' }));
    rows.push(row('2026-12-08', { wake_time: '11:00' })); // the day itself: excluded
    expect(suggestTime('wake_time', rows, '2026-12-08')).toBe('06:00');
  });

  it('counts logged days even when the key is missing on some', () => {
    const rows = [row('2026-12-07', {}), row('2026-12-06', { wake_time: '07:00' })];
    expect(suggestTime('wake_time', rows, '2026-12-08')).toBe('07:00');
  });
});

describe('lastNumber', () => {
  it('is the most recent logged value before the date', () => {
    const rows = [row('2026-12-05', { weight_kg: 78.9 }), row('2026-12-07', { weight_kg: 78.4 }), row('2026-12-06', {})];
    expect(lastNumber('weight_kg', rows, '2026-12-08')).toBe(78.4);
    expect(lastNumber('weight_kg', rows, '2026-12-06')).toBe(78.9);
    expect(lastNumber('steps', rows, '2026-12-08')).toBeNull();
  });
});
