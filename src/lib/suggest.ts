// Suggestions shown on Today. They are never saved until tapped (CLAUDE.md rule 5).
import type { DayRow, Json } from '../types';
import { isTimeString, minutesToTime, timeToMinutes } from './dates';

export const DEFAULT_TIMES: Record<string, string> = { sleep_time: '23:00', wake_time: '06:30' };

/**
 * The median of clock times, treating them as points on a 24-hour circle, so that
 * 23:40 and 00:20 have a median of 00:00 rather than 12:00.
 */
export function medianTime(times: string[]): string | null {
  const mins = times.filter(isTimeString).map(timeToMinutes);
  if (mins.length === 0) return null;
  // Cut the circle opposite the circular mean, then take an ordinary median.
  let sx = 0;
  let sy = 0;
  for (const m of mins) {
    const a = (m / 1440) * 2 * Math.PI;
    sx += Math.cos(a);
    sy += Math.sin(a);
  }
  const mean = ((Math.atan2(sy, sx) / (2 * Math.PI)) * 1440 + 1440) % 1440;
  const cut = (mean + 720) % 1440;
  const unwrapped = mins.map((m) => (m - cut + 1440) % 1440).sort((a, b) => a - b);
  const mid = Math.floor(unwrapped.length / 2);
  const median =
    unwrapped.length % 2 === 1
      ? (unwrapped[mid] ?? 0)
      : ((unwrapped[mid - 1] ?? 0) + (unwrapped[mid] ?? 0)) / 2;
  return minutesToTime(median + cut);
}

/** The 14 most recent logged days before `date`, newest first. */
export function recentRows(rows: DayRow[], date: string, count = 14): DayRow[] {
  return rows
    .filter((r) => r.log_date < date)
    .sort((a, b) => (a.log_date < b.log_date ? 1 : -1))
    .slice(0, count);
}

/** Suggested time for a time habit: the median over the last 14 logged days, or a default. */
export function suggestTime(key: string, rows: DayRow[], date: string): string | null {
  const values = recentRows(rows, date)
    .map((r) => r.data[key])
    .filter(isTimeString);
  return medianTime(values) ?? DEFAULT_TIMES[key] ?? null;
}

/** The last logged value of a number field before `date`, for its placeholder. */
export function lastNumber(key: string, rows: DayRow[], date: string): number | null {
  for (const r of recentRows(rows, date, rows.length)) {
    const v: Json | undefined = r.data[key];
    if (typeof v === 'number') return v;
  }
  return null;
}
