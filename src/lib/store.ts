// App state: the signed-in user, habits, rules, cached day rows and the sync queue.
// React reads it through useApp(); everything else calls the actions below.
import { useSyncExternalStore } from 'react';
import type { DayRow, DayType, DayView, Habit, Json, ScoreRule } from '../types';
import type { Api, HabitPatch, NewHabit } from './api';
import { addDays, localDate } from './dates';
import { classify, describe, isNetworkError, type AppError } from './errors';
import { defaultDayType, isClearing } from './habits';
import { LAYOUT_STEPS } from './habitLayout';
import { DAY_TYPE_KEY, viewDay } from './queue';
import { Syncer, type SyncState } from './sync';

export const CACHE_KEY = 'gh:cache:v1';
/** History shows 30 days; keep a few more so it works offline. */
export const RANGE_DAYS = 35;
/** The suggestion median needs the last 14 logged days. */
export const LATEST_DAYS = 14;

export type Phase = 'not-configured' | 'loading' | 'signed-out' | 'ready' | 'load-failed';

export interface AppState {
  phase: Phase;
  userId: string | null;
  email: string | null;
  habits: Habit[];
  rules: ScoreRule[];
  days: Record<string, DayRow>;
  /** Server data is complete from this date up to tomorrow (so a missing row means "not logged"). */
  knownFrom: string | null;
  loadError: AppError | null;
  /** Errors from Settings changes, shown in the sync chip like failed saves. */
  otherErrors: { at: number; what: string; error: AppError }[];
  online: boolean;
  refreshedAt: number | null;
  sync: SyncState;
}

interface Cache {
  userId: string;
  email: string;
  habits: Habit[];
  rules: ScoreRule[];
  days: Record<string, DayRow>;
  knownFrom: string | null;
}

/** Which day rows to keep offline: the last RANGE_DAYS days plus the LATEST_DAYS most recent rows. */
export function pruneDays(days: Record<string, DayRow>, today: string): Record<string, DayRow> {
  const from = addDays(today, -RANGE_DAYS);
  const latest = new Set(
    Object.keys(days)
      .sort()
      .reverse()
      .slice(0, LATEST_DAYS),
  );
  const out: Record<string, DayRow> = {};
  for (const [d, r] of Object.entries(days)) if (d >= from || latest.has(d)) out[d] = r;
  return out;
}

export class Store {
  private listeners = new Set<() => void>();
  private api: Api | null;
  private storage: Storage;
  readonly syncer: Syncer;
  private tidying = false;
  /** Dates whose row changed while a refresh was loading; the refresh must not overwrite them. */
  private touchedDuringRefresh: Set<string> | null = null;
  state: AppState;

  constructor(api: Api | null, storage: Storage = window.localStorage) {
    this.api = api;
    this.storage = storage;
    this.syncer = new Syncer({
      storage,
      send: (item) =>
        api ? api.send(item) : Promise.resolve({ ok: false, error: { code: '', message: 'Not configured yet.' } }),
      onRow: (date, row) => this.applyRow(date, row),
    });
    this.state = {
      phase: api ? 'loading' : 'not-configured',
      userId: null,
      email: null,
      habits: [],
      rules: [],
      days: {},
      knownFrom: null,
      loadError: null,
      otherErrors: [],
      online: typeof navigator === 'undefined' ? true : navigator.onLine,
      refreshedAt: null,
      sync: this.syncer.state,
    };
    this.syncer.subscribe(() => this.set({ sync: this.syncer.state }));
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  getState = () => this.state;

  private set(patch: Partial<AppState>) {
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn();
  }

  // --- Cache ----------------------------------------------------------------

  private readCache(): Cache | null {
    try {
      const raw = this.storage.getItem(CACHE_KEY);
      return raw ? (JSON.parse(raw) as Cache) : null;
    } catch {
      return null;
    }
  }

  private writeCache() {
    const s = this.state;
    if (!s.userId) return;
    const cache: Cache = {
      userId: s.userId,
      email: s.email ?? '',
      habits: s.habits,
      rules: s.rules,
      days: pruneDays(s.days, localDate()),
      knownFrom: s.knownFrom,
    };
    try {
      this.storage.setItem(CACHE_KEY, JSON.stringify(cache));
    } catch {
      // Storage full: the app still works online; nothing to lose but the offline copy.
    }
  }

  private applyRow(date: string, row: DayRow | null) {
    this.touchedDuringRefresh?.add(date);
    const days = { ...this.state.days };
    if (row) days[date] = row;
    else delete days[date];
    this.set({ days });
    this.writeCache();
  }

  // --- Start-up and loading ----------------------------------------------------

  /** Seed state from a cache (or fixtures) without touching the network. */
  hydrate(cache: Cache) {
    this.set({
      phase: 'ready',
      userId: cache.userId,
      email: cache.email,
      habits: cache.habits,
      rules: cache.rules,
      days: cache.days,
      knownFrom: cache.knownFrom,
    });
  }

  async start() {
    if (!this.api) return;
    this.api.onSignedOut(() => {
      if (this.state.phase === 'ready') this.set({ phase: 'signed-out' });
    });
    const session = await this.api.getSession();
    if (!session) {
      this.set({ phase: 'signed-out' });
      return;
    }
    const cache = this.readCache();
    if (cache && cache.userId === session.userId) {
      this.hydrate(cache);
      void this.syncer.flush();
      void this.refresh();
    } else {
      this.set({ userId: session.userId, email: session.email, phase: 'loading' });
      await this.refresh();
    }
  }

  /** Bootstrap the user and load habits, rules and recent days from the server. */
  async refresh(): Promise<void> {
    const api = this.api;
    if (!api) return;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const touched = new Set<string>();
    this.touchedDuringRefresh = touched;
    try {
      await this.load(api, tz, touched);
    } finally {
      if (this.touchedDuringRefresh === touched) this.touchedDuringRefresh = null;
    }
  }

  private async load(api: Api, tz: string, touched: Set<string>): Promise<void> {
    const boot = await api.bootstrap(tz);
    if (!boot.ok) return this.loadFailed(boot.error);
    const today = localDate();
    const from = addDays(today, -RANGE_DAYS);
    const [habits, rules, range, latest] = await Promise.all([
      api.loadHabits(),
      api.loadRules(),
      api.loadDays(from, addDays(today, 1)),
      api.loadLatestDays(LATEST_DAYS),
    ]);
    for (const r of [habits, rules, range, latest]) if (!r.ok) return this.loadFailed(r.error);
    if (!habits.ok || !rules.ok || !range.ok || !latest.ok) return;
    const days: Record<string, DayRow> = {};
    // Keep older rows fetched one by one; the range replaces everything inside it.
    for (const [d, r] of Object.entries(this.state.days)) if (d < from) days[d] = r;
    for (const r of [...latest.value, ...range.value]) days[r.log_date] = r;
    // A save that finished while this was loading is newer than what was loaded.
    for (const d of touched) {
      const current = this.state.days[d];
      if (current) days[d] = current;
      else delete days[d];
    }
    this.set({
      phase: 'ready',
      habits: habits.value,
      rules: rules.value,
      days,
      knownFrom: from,
      loadError: null,
      refreshedAt: Date.now(),
    });
    this.writeCache();
    void this.syncer.flush();
    await this.tidyHabits();
  }

  /**
   * Apply the owner's December 2026 habit layout steps once each (src/lib/habitLayout.ts),
   * through the same edits Settings makes. Stops at the first failure, shows it in
   * the sync chip, and tries again after the next refresh.
   */
  async tidyHabits(): Promise<void> {
    const api = this.api;
    if (!api || this.tidying) return;
    this.tidying = true;
    try {
      for (const step of LAYOUT_STEPS) {
        const plan = step(this.state.habits);
        if (!plan) continue;
        for (const u of plan.updates) {
          const res = await api.updateHabit(u.id, u.patch);
          if (!res.ok) return this.reportError('Tidying your habits', res.error);
          if (res.value?.key) this.set({ habits: this.state.habits.map((h) => (h.id === u.id ? res.value : h)) });
        }
        for (const habit of plan.inserts) {
          const res = await api.addHabit(habit);
          // 23505: another device added it a moment ago.
          if (!res.ok && res.error.code !== '23505') return this.reportError('Tidying your habits', res.error);
        }
        // Reload, so the next step plans from what the server now holds.
        const fresh = await api.loadHabits();
        if (!fresh.ok) return this.reportError('Tidying your habits', fresh.error);
        this.set({ habits: fresh.value });
        this.writeCache();
      }
    } finally {
      this.tidying = false;
    }
  }

  private loadFailed(error: AppError) {
    const action = classify(error);
    if (action === 'auth') {
      this.set({ phase: 'signed-out' });
      return;
    }
    if (this.state.phase === 'ready') {
      // Working from the cache. A lost connection is normal; anything else is shown.
      if (!isNetworkError(error)) this.reportError('Loading your data', error);
      return;
    }
    this.set({ phase: 'load-failed', loadError: error });
  }

  /** Make sure a day outside the cached range has been fetched (when online). */
  async ensureDay(date: string) {
    const api = this.api;
    const s = this.state;
    if (!api || s.phase !== 'ready' || s.days[date]) return;
    if (s.knownFrom && date >= s.knownFrom) return;
    const res = await api.loadDay(date);
    if (res.ok && res.value) this.applyRow(date, res.value);
  }

  // --- Auth -------------------------------------------------------------------

  async signIn(email: string, password: string): Promise<AppError | null> {
    if (!this.api) return { code: '', message: 'Not configured yet.' };
    const res = await this.api.signIn(email, password);
    if (!res.ok) return res.error;
    const cache = this.readCache();
    if (cache && cache.userId === res.value.userId) {
      this.hydrate(cache);
    } else {
      this.set({ userId: res.value.userId, email: res.value.email, habits: [], rules: [], days: {}, knownFrom: null });
    }
    this.set({ userId: res.value.userId, email: res.value.email, phase: this.state.phase === 'ready' ? 'ready' : 'loading' });
    await this.refresh();
    this.syncer.resume();
    return null;
  }

  async signOut() {
    await this.api?.signOut();
    this.syncer.clear();
    this.storage.removeItem(CACHE_KEY);
    this.set({ phase: 'signed-out', userId: null, email: null, habits: [], rules: [], days: {}, knownFrom: null });
  }

  // --- Day edits (all go through the queue) ----------------------------------

  view(date: string): DayView {
    return viewDay(date, this.state.days[date], this.state.sync.queue);
  }

  setEntry(date: string, key: string, value: Json) {
    const v = this.view(date);
    if (isClearing(value) && v.data[key] === undefined) return;
    if (v.dayType === null && !isClearing(value)) {
      // Save the default day type just before the day's first edit.
      this.syncer.add(date, DAY_TYPE_KEY, defaultDayType(date));
    }
    this.syncer.add(date, key, value);
  }

  setDayType(date: string, dayType: DayType) {
    this.syncer.add(date, DAY_TYPE_KEY, dayType);
  }

  // --- Settings (online only; failures show in the sync chip) ----------------

  reportError(what: string, error: AppError) {
    this.set({ otherErrors: [...this.state.otherErrors, { at: Date.now(), what, error }] });
  }

  dismissErrors() {
    this.syncer.dismissFailures();
    this.set({ otherErrors: [] });
  }

  async updateHabit(id: string, patch: HabitPatch): Promise<boolean> {
    if (!this.api) return false;
    const res = await this.api.updateHabit(id, patch);
    if (!res.ok) {
      const h = this.state.habits.find((x) => x.id === id);
      this.reportError(`Changing "${h?.label ?? id}"`, res.error);
      return false;
    }
    this.set({ habits: this.state.habits.map((h) => (h.id === id ? res.value : h)) });
    this.writeCache();
    return true;
  }

  async addHabit(habit: NewHabit): Promise<boolean> {
    if (!this.api) return false;
    const res = await this.api.addHabit(habit);
    if (!res.ok) {
      this.reportError(`Adding "${habit.label}"`, res.error);
      return false;
    }
    this.set({ habits: [...this.state.habits, res.value] });
    this.writeCache();
    return true;
  }

  // --- Connectivity -----------------------------------------------------------

  setOnline(online: boolean) {
    this.set({ online });
    if (online) void this.syncer.flush();
  }

  /** The app came back to the foreground: send what's waiting, and refresh if stale. */
  regainedFocus() {
    void this.syncer.flush();
    const stale = !this.state.refreshedAt || Date.now() - this.state.refreshedAt > 5 * 60_000;
    if (this.state.phase === 'ready' && stale && this.state.online) void this.refresh();
  }
}

export type SyncChip =
  | { kind: 'synced'; text: string }
  | { kind: 'waiting'; text: string }
  | { kind: 'offline'; text: string }
  | { kind: 'error'; text: string };

/** The header's sync chip: synced ✓ · 3 waiting · offline · 3 waiting · error · tap for details */
export function syncChip(s: Pick<AppState, 'online' | 'otherErrors' | 'sync'>): SyncChip {
  const n = s.sync.queue.length;
  if (s.sync.failures.length > 0 || s.otherErrors.length > 0 || s.sync.halted === 'blocked') {
    return { kind: 'error', text: 'error · tap for details' };
  }
  if (!s.online || s.sync.networkDown) return { kind: 'offline', text: n > 0 ? `offline · ${n} waiting` : 'offline' };
  if (n > 0) return { kind: 'waiting', text: `${n} waiting` };
  return { kind: 'synced', text: 'synced ✓' };
}

export function errorLines(s: AppState): string[] {
  return [
    ...s.sync.failures.map(
      (f) =>
        `${f.dropped ? 'Not saved' : 'Stopped at'} ${f.item.key === DAY_TYPE_KEY ? 'day type' : f.item.key} on ${f.item.date}: ${describe(f.error)}`,
    ),
    ...s.otherErrors.map((e) => `${e.what}: ${describe(e.error)}`),
  ];
}

// --- React glue -------------------------------------------------------------

let current: Store | null = null;

export function setStore(s: Store) {
  current = s;
}

export function getStore(): Store {
  if (!current) throw new Error('Store not created');
  return current;
}

export function useApp(): AppState {
  const s = getStore();
  return useSyncExternalStore(s.subscribe, s.getState);
}
