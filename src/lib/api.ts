// Every call the app makes to Supabase. The rest of the app talks to this interface,
// so tests can swap in fixtures.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { DayRow, Habit, Json, ScoreRule } from '../types';
import { toAppError, type AppError } from './errors';
import { DAY_TYPE_KEY, type QueueItem } from './queue';
import type { SendResult } from './sync';

export type Result<T> = { ok: true; value: T } | { ok: false; error: AppError };

export type HabitPatch = Partial<
  Pick<
    Habit,
    | 'label'
    | 'section'
    | 'placement'
    | 'sort_order'
    | 'archived'
    | 'options'
    | 'unit'
    | 'step'
    | 'min_value'
    | 'max_value'
    | 'show_when'
    | 'polarity'
  >
>;

export type NewHabit = Pick<Habit, 'key' | 'label' | 'section' | 'input_type' | 'placement' | 'sort_order' | 'polarity'> &
  Partial<Pick<Habit, 'options' | 'unit' | 'step' | 'min_value' | 'max_value'>>;

export interface Api {
  getSession(): Promise<{ userId: string; email: string } | null>;
  onSignedOut(fn: () => void): void;
  signIn(email: string, password: string): Promise<Result<{ userId: string; email: string }>>;
  signOut(): Promise<void>;
  bootstrap(timezone: string): Promise<Result<Json>>;
  loadHabits(): Promise<Result<Habit[]>>;
  loadRules(): Promise<Result<ScoreRule[]>>;
  loadDays(from: string, to: string): Promise<Result<DayRow[]>>;
  loadLatestDays(count: number): Promise<Result<DayRow[]>>;
  loadDay(date: string): Promise<Result<DayRow | null>>;
  send(item: QueueItem): Promise<SendResult>;
  updateHabit(id: string, patch: HabitPatch): Promise<Result<Habit>>;
  addHabit(habit: NewHabit): Promise<Result<Habit>>;
}

const DAY_COLUMNS = 'log_date, day_type, data, score, score_breakdown, updated_at';

/** A function returning a day_logs row answers with nulls when there is no row. */
export function normaliseRow(data: unknown): DayRow | null {
  if (!data || typeof data !== 'object') return null;
  const r = (Array.isArray(data) ? data[0] : data) as Partial<DayRow> | undefined;
  if (!r || !r.log_date) return null;
  return {
    log_date: r.log_date,
    day_type: r.day_type ?? null,
    data: r.data ?? {},
    score: Number(r.score ?? 0),
    score_breakdown: (r.score_breakdown ?? []).map((b) => ({ ...b, points: Number(b.points) })),
    updated_at: r.updated_at,
  };
}

function normaliseHabit(h: Habit): Habit {
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return { ...h, step: num(h.step), min_value: num(h.min_value), max_value: num(h.max_value) };
}

function normaliseRule(r: ScoreRule): ScoreRule {
  return { ...r, points: Number(r.points), threshold: r.threshold === null ? null : Number(r.threshold) };
}

export function createApi(url: string, key: string): Api {
  const sb: SupabaseClient = createClient(url, key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });

  const fail = <T,>(error: unknown, status?: number): Result<T> => ({ ok: false, error: toAppError(error, status) });
  const caught = <T,>(e: unknown): Result<T> => ({ ok: false, error: toAppError(e, 0) });

  return {
    async getSession() {
      const { data } = await sb.auth.getSession();
      const u = data.session?.user;
      return u ? { userId: u.id, email: u.email ?? '' } : null;
    },

    onSignedOut(fn) {
      sb.auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_OUT') fn();
      });
    },

    async signIn(email, password) {
      try {
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error) return fail(error, error.status);
        return { ok: true, value: { userId: data.user.id, email: data.user.email ?? email } };
      } catch (e) {
        return caught(e);
      }
    },

    async signOut() {
      await sb.auth.signOut({ scope: 'local' });
    },

    async bootstrap(timezone) {
      try {
        const { data, error, status } = await sb.rpc('bootstrap_user', { p_timezone: timezone });
        return error ? fail(error, status) : { ok: true, value: data as Json };
      } catch (e) {
        return caught(e);
      }
    },

    async loadHabits() {
      try {
        const { data, error, status } = await sb.from('habits').select('*').order('sort_order');
        return error ? fail(error, status) : { ok: true, value: (data as Habit[]).map(normaliseHabit) };
      } catch (e) {
        return caught(e);
      }
    },

    async loadRules() {
      try {
        const { data, error, status } = await sb.from('score_rules').select('*').order('meter_slot');
        return error ? fail(error, status) : { ok: true, value: (data as ScoreRule[]).map(normaliseRule) };
      } catch (e) {
        return caught(e);
      }
    },

    async loadDays(from, to) {
      try {
        const { data, error, status } = await sb
          .from('day_logs')
          .select(DAY_COLUMNS)
          .gte('log_date', from)
          .lte('log_date', to)
          .order('log_date', { ascending: false });
        if (error) return fail(error, status);
        return { ok: true, value: (data ?? []).map(normaliseRow).filter((r): r is DayRow => r !== null) };
      } catch (e) {
        return caught(e);
      }
    },

    async loadLatestDays(count) {
      try {
        const { data, error, status } = await sb
          .from('day_logs')
          .select(DAY_COLUMNS)
          .order('log_date', { ascending: false })
          .limit(count);
        if (error) return fail(error, status);
        return { ok: true, value: (data ?? []).map(normaliseRow).filter((r): r is DayRow => r !== null) };
      } catch (e) {
        return caught(e);
      }
    },

    async loadDay(date) {
      try {
        const { data, error, status } = await sb.from('day_logs').select(DAY_COLUMNS).eq('log_date', date).maybeSingle();
        return error ? fail(error, status) : { ok: true, value: normaliseRow(data) };
      } catch (e) {
        return caught(e);
      }
    },

    async send(item) {
      try {
        const { data: session } = await sb.auth.getSession();
        if (!session.session) {
          return { ok: false, error: { code: '28000', message: 'Sign in first.' } };
        }
        const { data, error, status } =
          item.key === DAY_TYPE_KEY
            ? await sb.rpc('set_day_type', { p_date: item.date, p_day_type: item.value })
            : await sb.rpc('set_entry', { p_date: item.date, p_key: item.key, p_value: item.value });
        if (error) return { ok: false, error: toAppError(error, status) };
        return { ok: true, row: normaliseRow(data) };
      } catch (e) {
        return { ok: false, error: toAppError(e, 0) };
      }
    },

    async updateHabit(id, patch) {
      try {
        const { data, error, status } = await sb.from('habits').update(patch).eq('id', id).select('*').single();
        return error ? fail(error, status) : { ok: true, value: normaliseHabit(data as Habit) };
      } catch (e) {
        return caught(e);
      }
    },

    async addHabit(habit) {
      try {
        const { data, error, status } = await sb.from('habits').insert(habit).select('*').single();
        return error ? fail(error, status) : { ok: true, value: normaliseHabit(data as Habit) };
      } catch (e) {
        return caught(e);
      }
    },
  };
}
