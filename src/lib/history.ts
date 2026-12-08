import { addDays } from './dates';

/**
 * Days logged in a row, ending today, or yesterday while today isn't logged yet.
 * `isLogged` says whether a date has a row (or edits waiting to become one).
 * `knownFrom` is the earliest date the app has complete data for; a streak that
 * reaches it is reported as open-ended.
 */
export function streak(today: string, isLogged: (d: string) => boolean, knownFrom: string | null): { days: number; atLeast: boolean } {
  let d = isLogged(today) ? today : addDays(today, -1);
  let n = 0;
  while (isLogged(d)) {
    n += 1;
    if (knownFrom && d <= knownFrom) return { days: n, atLeast: true };
    d = addDays(d, -1);
  }
  return { days: n, atLeast: false };
}

export function streakText(s: { days: number; atLeast: boolean }): string {
  if (s.days === 0) return 'No logging streak yet. Log today to start one.';
  if (s.days === 1) return 'Logged 1 day in a row';
  return `Logged ${s.days}${s.atLeast ? '+' : ''} days in a row`;
}

/** The last `count` dates, newest first, starting today. */
export function lastDays(today: string, count = 30): string[] {
  return Array.from({ length: count }, (_, i) => addDays(today, -i));
}
