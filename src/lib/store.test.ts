import { beforeEach, describe, expect, it, vi } from 'vitest';
import starter from '../../scripts/fixtures/screenshot-data.json';
import type { DayRow, Habit } from '../types';
import { dayRow, HABITS, RULES } from '../test/fixtures';
import { fakeApi } from '../test/fakeApi';
import type { HabitPatch, NewHabit } from './api';
import type { AppError } from './errors';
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

describe('tidying habits to the December 2026 layout', () => {
  const seed = (starter.habits as unknown as Habit[]).map((h) => ({ ...h }));

  function serverApi(fail?: { key: string; error: AppError }) {
    // A tiny stand-in for the habits table: applies patches and inserts like PostgREST would.
    let rows = seed.map((h) => ({ ...h }));
    return fakeApi({
      loadHabits: vi.fn(async () => ({ ok: true as const, value: rows.map((h) => ({ ...h })) })),
      updateHabit: vi.fn(async (id: string, patch: HabitPatch) => {
        const row = rows.find((h) => h.id === id)!;
        if (fail && row.key === fail.key) return { ok: false as const, error: fail.error };
        Object.assign(row, patch);
        return { ok: true as const, value: { ...row } };
      }),
      addHabit: vi.fn(async (habit: NewHabit) => {
        if (rows.some((h) => h.key === habit.key)) return { ok: false as const, error: { code: '23505', message: 'duplicate key' } };
        const row = { id: `new-${habit.key}`, options: null, unit: null, step: null, min_value: null, max_value: null, show_when: null, archived: false, ...habit } as Habit;
        rows = [...rows, row];
        return { ok: true as const, value: { ...row } };
      }),
    });
  }

  it('applies the layout once, after loading', async () => {
    const api = serverApi();
    const store = new Store(api, localStorage);
    await store.refresh();
    const visible = store.state.habits.filter((h) => !h.archived);
    expect(visible.some((h) => h.label === 'HIIT')).toBe(true);
    expect(visible.some((h) => h.label === 'HH Socials')).toBe(true);
    expect(visible.some((h) => h.placement === 'more')).toBe(false);
    expect(new Set(visible.map((h) => h.section))).toEqual(new Set(['Morning', 'Training', 'Nutrition', 'Productivity', 'Evening']));
    // Both steps ran: Core and Quads are in, Nap is out.
    expect(visible.map((h) => h.key)).toEqual(expect.arrayContaining(['core', 'quads', 'productivity_rating', 'post_meal_walk']));
    expect(visible.some((h) => h.key === 'nap')).toBe(false);
    expect(store.state.otherErrors).toEqual([]);
    const calls = vi.mocked(api.updateHabit).mock.calls.length;
    await store.refresh();
    expect(vi.mocked(api.updateHabit).mock.calls.length).toBe(calls); // nothing more to do
  });

  it('stops at a failure, shows the server’s message, and finishes on a later refresh', async () => {
    const error: AppError = { code: '42501', message: 'permission denied for table habits', status: 403 };
    const api = serverApi({ key: 'vitamins', error });
    const store = new Store(api, localStorage);
    await store.refresh();
    expect(store.state.otherErrors[0]).toMatchObject({ what: 'Tidying your habits', error });
    expect(store.state.habits.some((h) => h.key === 'hiit')).toBe(false);
    vi.mocked(api.updateHabit).mockImplementation(async (id: string, patch: HabitPatch) => ({ ok: true as const, value: { ...seed.find((h) => h.id === id)!, ...patch } }));
    await store.refresh();
    expect(store.state.habits.some((h) => h.key === 'hiit')).toBe(true);
  });

  it('treats HIIT already added by another device as done', async () => {
    const api = serverApi();
    await api.addHabit({ key: 'hiit', label: 'HIIT', section: 'Training', input_type: 'check', placement: 'daily', sort_order: 235, polarity: 'good' });
    const store = new Store(api, localStorage);
    store.hydrate({ userId: 'u1', email: 'e', habits: seed, rules: RULES, days: {}, knownFrom: null });
    await store.tidyHabits();
    expect(store.state.otherErrors).toEqual([]);
  });
});
