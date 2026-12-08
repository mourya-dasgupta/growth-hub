import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DayRow } from '../types';
import { dayRow } from '../test/fixtures';
import type { AppError } from './errors';
import { Syncer, type SendResult } from './sync';
import type { QueueItem } from './queue';

const D = '2026-12-08';
const NET: AppError = { code: '', message: 'TypeError: Failed to fetch', status: 0 };

function harness(responses: ((item: QueueItem) => SendResult)[]) {
  const sent: QueueItem[] = [];
  const rows: [string, DayRow | null][] = [];
  const timers: { fn: () => void; ms: number }[] = [];
  let i = 0;
  const syncer = new Syncer({
    storage: localStorage,
    send: async (item) => {
      sent.push(item);
      const r = responses[Math.min(i, responses.length - 1)]!;
      i += 1;
      return r(item);
    },
    onRow: (date, row) => rows.push([date, row]),
    setTimer: (fn, ms) => {
      timers.push({ fn, ms });
      return timers.length;
    },
    clearTimer: () => {},
  });
  return { syncer, sent, rows, timers };
}

const ok = (item: QueueItem): SendResult => ({ ok: true, row: dayRow(item.date, { [item.key]: item.value }) });
const err = (e: AppError) => (): SendResult => ({ ok: false, error: e });

beforeEach(() => localStorage.clear());

describe('Syncer', () => {
  it('sends in order and stores each returned row', async () => {
    const h = harness([ok]);
    h.syncer.add(D, 'gym', true);
    h.syncer.add(D, 'stretching', true);
    await vi.waitFor(() => expect(h.syncer.state.queue).toHaveLength(0));
    expect(h.sent.map((s) => s.key)).toEqual(['gym', 'stretching']);
    expect(h.rows.map(([d]) => d)).toEqual([D, D]);
    expect(JSON.parse(localStorage.getItem('gh:queue:v1')!)).toEqual([]);
  });

  it('keeps edits on a network error and retries after 2 s, 5 s, 15 s, then 60 s', async () => {
    const h = harness([err(NET), err(NET), err(NET), err(NET), ok]);
    h.syncer.add(D, 'gym', true);
    await vi.waitFor(() => expect(h.timers).toHaveLength(1));
    expect(h.syncer.state.networkDown).toBe(true);
    expect(h.syncer.state.queue).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem('gh:queue:v1')!)).toHaveLength(1);
    for (let k = 1; k < 4; k++) {
      h.timers[k - 1]!.fn();
      await vi.waitFor(() => expect(h.timers).toHaveLength(k + 1));
    }
    expect(h.timers.map((t) => t.ms)).toEqual([2000, 5000, 15000, 60000]);
    h.timers[3]!.fn();
    await vi.waitFor(() => expect(h.syncer.state.queue).toHaveLength(0));
    expect(h.syncer.state.networkDown).toBe(false);
    expect(h.syncer.state.attempt).toBe(0);
  });

  it('retries a 5xx', async () => {
    const h = harness([err({ code: '', message: 'Bad gateway', status: 502 }), ok]);
    h.syncer.add(D, 'gym', true);
    await vi.waitFor(() => expect(h.timers).toHaveLength(1));
    expect(h.syncer.state.networkDown).toBe(false);
    h.timers[0]!.fn();
    await vi.waitFor(() => expect(h.syncer.state.queue).toHaveLength(0));
  });

  it('drops a value the server rejects (22023, 23514), records the full message, and carries on', async () => {
    const msg = '"Weight" must be between 30 and 250.';
    const h = harness([err({ code: '22023', message: msg, status: 400 }), ok]);
    h.syncer.add(D, 'weight_kg', 999);
    h.syncer.add(D, 'gym', true);
    await vi.waitFor(() => expect(h.syncer.state.queue).toHaveLength(0));
    expect(h.syncer.state.failures).toHaveLength(1);
    expect(h.syncer.state.failures[0]!.error.message).toBe(msg);
    expect(h.syncer.state.failures[0]!.dropped).toBe(true);
    expect(h.sent.map((s) => s.key)).toEqual(['weight_kg', 'gym']);
  });

  it('keeps the queue on 28000 and resumes after sign-in', async () => {
    const h = harness([err({ code: '28000', message: 'Sign in first.', status: 400 }), ok]);
    h.syncer.add(D, 'gym', true);
    await vi.waitFor(() => expect(h.syncer.state.halted).toBe('auth'));
    expect(h.syncer.state.queue).toHaveLength(1);
    h.syncer.add(D, 'stretching', true); // more edits while signed out: kept, not sent
    await h.syncer.flush();
    expect(h.sent).toHaveLength(1);
    h.syncer.resume();
    await vi.waitFor(() => expect(h.syncer.state.queue).toHaveLength(0));
    expect(h.sent.map((s) => s.key)).toEqual(['gym', 'gym', 'stretching']);
  });

  it('stops on 42501 without retrying, and shows it in full', async () => {
    const e: AppError = { code: '42501', message: 'permission denied for function set_entry', status: 403 };
    const h = harness([err(e), ok]);
    h.syncer.add(D, 'gym', true);
    await vi.waitFor(() => expect(h.syncer.state.halted).toBe('blocked'));
    expect(h.timers).toHaveLength(0);
    expect(h.syncer.state.failures[0]!.error).toEqual(e);
    expect(h.syncer.state.queue).toHaveLength(1);
    h.syncer.discardFirst();
    await vi.waitFor(() => expect(h.syncer.state.queue).toHaveLength(0));
    expect(h.syncer.state.halted).toBeNull();
  });

  it('sends the newer value when a field is edited while its older value is in flight', async () => {
    let release: (r: SendResult) => void = () => {};
    const sent: unknown[] = [];
    const syncer = new Syncer({
      storage: localStorage,
      send: (item) => {
        sent.push(item.value);
        if (sent.length === 1) return new Promise<SendResult>((r) => (release = r));
        return Promise.resolve(ok(item));
      },
      onRow: () => {},
    });
    syncer.add(D, 'weight_kg', 78.1);
    syncer.add(D, 'weight_kg', 78.4);
    release(ok({ id: '', date: D, key: 'weight_kg', value: 78.1, seq: 1 }));
    await vi.waitFor(() => expect(syncer.state.queue).toHaveLength(0));
    expect(sent).toEqual([78.1, 78.4]);
  });

  it('reloads a waiting queue from storage (closing and reopening the app)', () => {
    const a = harness([err(NET)]);
    a.syncer.add(D, 'gym', true);
    const b = new Syncer({ storage: localStorage, send: async (i) => ok(i), onRow: () => {} });
    expect(b.state.queue.map((q) => q.key)).toEqual(['gym']);
  });
});
