import { describe, expect, it } from 'vitest';
import { formatIST, versionLine } from './version';

describe('version stamp', () => {
  it('formats build time in IST', () => {
    // 12:35 UTC is 18:05 IST.
    expect(formatIST(Date.UTC(2026, 11, 8, 12, 35))).toBe('08 Dec 2026, 18:05 IST');
    expect(formatIST(Date.UTC(2026, 11, 8, 18, 30))).toBe('09 Dec 2026, 00:00 IST');
  });
  it('builds the footer line', () => {
    expect(versionLine('abc1234', Date.UTC(2026, 11, 8, 12, 35))).toBe('Version abc1234 · built 08 Dec 2026, 18:05 IST');
  });
});
