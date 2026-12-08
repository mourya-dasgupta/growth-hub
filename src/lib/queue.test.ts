import { describe, expect, it } from 'vitest';
import { dayRow } from '../test/fixtures';
import { DAY_TYPE_KEY, enqueue, loadQueue, nextSeq, retryDelay, saveQueue, settle, viewDay, type QueueItem } from './queue';

const D = '2026-12-08';

describe('queue coalescing', () => {
  it('replaces an older value for the same field and moves it last', () => {
    let q: QueueItem[] = [];
    q = enqueue(q, D, 'weight_kg', 78.1, 1);
    q = enqueue(q, D, 'gym', true, 2);
    q = enqueue(q, D, 'weight_kg', 78.4, 3);
    expect(q.map((i) => [i.id, i.value])).toEqual([
      [`${D}|gym`, true],
      [`${D}|weight_kg`, 78.4],
    ]);
  });

  it('keeps the same field on different days apart', () => {
    let q: QueueItem[] = [];
    q = enqueue(q, D, 'gym', true, 1);
    q = enqueue(q, '2026-12-07', 'gym', true, 2);
    expect(q).toHaveLength(2);
  });

  it('keys the day type as date|__day_type', () => {
    const q = enqueue([], D, DAY_TYPE_KEY, 'WFH', 1);
    expect(q[0]!.id).toBe(`${D}|__day_type`);
  });

  it('settles only the version that was sent', () => {
    let q = enqueue([], D, 'weight_kg', 78.1, 1);
    const sent = q[0]!;
    q = enqueue(q, D, 'weight_kg', 78.4, 2); // edited again while the first was in flight
    q = settle(q, sent);
    expect(q.map((i) => i.value)).toEqual([78.4]);
    q = settle(q, q[0]!);
    expect(q).toEqual([]);
  });

  it('numbers items in order', () => {
    expect(nextSeq([])).toBe(1);
    expect(nextSeq(enqueue(enqueue([], D, 'a', 1, 4), D, 'b', 1, 7))).toBe(8);
  });

  it('round-trips through storage under gh:queue:v1', () => {
    const q = enqueue([], D, 'gym', true, 1);
    saveQueue(localStorage, q);
    expect(localStorage.getItem('gh:queue:v1')).toContain('gym');
    expect(loadQueue(localStorage)).toEqual(q);
    localStorage.setItem('gh:queue:v1', '{broken');
    expect(loadQueue(localStorage)).toEqual([]);
  });
});

describe('merging the cache with queued edits', () => {
  it('applies queued values on top of the server row', () => {
    const row = dayRow(D, { gym: true, weight_kg: 78.1, biggest_win: 'x' });
    let q: QueueItem[] = [];
    q = enqueue(q, D, 'weight_kg', 78.4, 1);
    q = enqueue(q, D, 'gym', null, 2); // untick
    q = enqueue(q, D, 'biggest_win', '', 3); // clear text
    q = enqueue(q, D, 'muscle_focus', [], 4); // empty list clears
    q = enqueue(q, D, 'stretching', true, 5);
    q = enqueue(q, D, DAY_TYPE_KEY, 'Sick', 6);
    q = enqueue(q, '2026-12-07', 'running', true, 7); // another day: ignored
    const v = viewDay(D, row, q);
    expect(v.data).toEqual({ weight_kg: 78.4, stretching: true });
    expect(v.dayType).toBe('Sick');
    expect(v.pending).toBe(true);
    expect(v.row).toBe(row);
    expect(row.data.gym).toBe(true); // the cached row itself is untouched
  });

  it('shows a day with no row and no edits as empty', () => {
    const v = viewDay(D, undefined, []);
    expect(v).toEqual({ date: D, row: null, dayType: null, data: {}, pending: false });
  });

  it('treats false as unticked', () => {
    const v = viewDay(D, dayRow(D, { gym: true }), enqueue([], D, 'gym', false, 1));
    expect(v.data.gym).toBeUndefined();
  });
});

describe('retry delays', () => {
  it('are 2 s, 5 s, 15 s, then every 60 s', () => {
    expect([0, 1, 2, 3, 4, 10].map(retryDelay)).toEqual([2000, 5000, 15000, 60000, 60000, 60000]);
  });
});
