import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DayRow } from '../types';
import { dayRow, HABITS, RULES } from '../test/fixtures';
import { fakeApi } from '../test/fakeApi';
import type { SendResult } from './sync';
import { pruneDays, Store, syncChip } from './store';

const D = '2026-12-08';

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 8, 21, 0));
});

describe('refresh racing a save', () => {
  it('keeps a row saved while the refresh was loading', async () => {
    let releaseDays: (rows: DayRow[]) => void = () => {};
    const api = fakeApi({
      loadHabits: async () => ({ ok: true, value: HABITS }),
      loadRules: async () => ({ ok: true, value: RULES }),
      loadDays: () => new Promise((r) => (releaseDays = (rows) => r({ ok: true, value: rows }))),
      send: async (item): Promise<SendResult> => ({ ok: true, row: dayRow(item.date, { gym: true }, ['Trained'], 1) }),
    });
    const store = new Store(api, localStorage);
    store.hydrate({ userId: 'u1', email: 'e', habits: HABITS, rules: RULES, days: {}, knownFrom: null });
    const refreshing = store.refresh();
    store.setEntry(D, 'gym', true);
    await vi.waitFor(() => expect(store.state.sync.queue).toHaveLength(0));
    expect(store.state.days[D]?.score).toBe(1);
    releaseDays([dayRow(D, {}, [], 0)]); // loaded before the save landed
    await refreshing;
    expect(store.state.days[D]?.score).toBe(1);
    expect(store.view(D).data.gym).toBe(true);
  });
});

describe('cache', () => {
  it('keeps the last 35 days and the 14 most recent rows', () => {
    const days: Record<string, DayRow> = {};
    for (const d of ['2026-12-08', '2026-11-03', '2026-10-01', '2025-01-01']) days[d] = dayRow(d, {});
    const kept = Object.keys(pruneDays(days, D)).sort();
    expect(kept).toEqual(['2025-01-01', '2026-10-01', '2026-11-03', '2026-12-08']); // all within the 14 most recent
    for (let i = 1; i <= 20; i++) days[`2026-0${(i % 9) + 1}-${String(i).padStart(2, '0')}`] = dayRow('x', {});
    const kept2 = pruneDays(days, D);
    expect(Object.keys(kept2)).toContain('2026-12-08');
    expect(Object.keys(kept2)).toContain('2026-11-03');
    expect(Object.keys(kept2).length).toBeLessThanOrEqual(16);
  });

  it('writes the cache after a save and reopens from it', async () => {
    const api = fakeApi({ send: async (item): Promise<SendResult> => ({ ok: true, row: dayRow(item.date, { gym: true }, ['Trained'], 1) }) });
    const store = new Store(api, localStorage);
    store.hydrate({ userId: 'u1', email: 'e', habits: HABITS, rules: RULES, days: {}, knownFrom: null });
    store.setEntry(D, 'gym', true);
    await vi.waitFor(() => expect(store.state.sync.queue).toHaveLength(0));
    const cache = JSON.parse(localStorage.getItem('gh:cache:v1')!);
    expect(cache.days[D].score).toBe(1);
    expect(cache.habits).toHaveLength(HABITS.length);
  });
});

describe('sync chip', () => {
  const base = { online: true, otherErrors: [], sync: { queue: [], halted: null, networkDown: false, attempt: 0, failures: [], lastSyncedAt: null } };
  const q = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `${i}`, date: D, key: `k${i}`, value: true, seq: i }));
  it('reads synced, waiting, offline and error', () => {
    expect(syncChip(base).text).toBe('synced ✓');
    expect(syncChip({ ...base, sync: { ...base.sync, queue: q(3) } }).text).toBe('3 waiting');
    expect(syncChip({ ...base, online: false, sync: { ...base.sync, queue: q(3) } }).text).toBe('offline · 3 waiting');
    expect(syncChip({ ...base, sync: { ...base.sync, queue: q(2), networkDown: true } }).text).toBe('offline · 2 waiting');
    expect(
      syncChip({ ...base, sync: { ...base.sync, failures: [{ at: 0, item: q(1)[0]!, error: { code: '22023', message: 'x' }, dropped: true }] } }).text,
    ).toBe('error · tap for details');
  });
});
