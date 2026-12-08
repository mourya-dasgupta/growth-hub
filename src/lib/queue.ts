// The edit queue: every edit waits here (in localStorage) until the server accepts it.
// Items are keyed `date|key`, so a newer value for a field replaces an older one.
import type { DayRow, DayType, DayView, Json } from '../types';
import { isClearing } from './habits';

export const QUEUE_KEY = 'gh:queue:v1';
export const DAY_TYPE_KEY = '__day_type';

export interface QueueItem {
  id: string; // `${date}|${key}`
  date: string;
  key: string; // a habit key, or __day_type
  value: Json;
  seq: number; // increases with every enqueue; tells a replaced item from the one in flight
}

export function itemId(date: string, key: string): string {
  return `${date}|${key}`;
}

/** Add an edit, replacing any older edit to the same field. The new one goes last. */
export function enqueue(queue: QueueItem[], date: string, key: string, value: Json, seq: number): QueueItem[] {
  const id = itemId(date, key);
  return [...queue.filter((q) => q.id !== id), { id, date, key, value, seq }];
}

/** Remove an item once sent, unless a newer edit replaced it meanwhile. */
export function settle(queue: QueueItem[], sent: QueueItem): QueueItem[] {
  return queue.filter((q) => !(q.id === sent.id && q.seq === sent.seq));
}

export function nextSeq(queue: QueueItem[]): number {
  return queue.reduce((m, q) => Math.max(m, q.seq), 0) + 1;
}

/** The day as shown: the cached server row with queued edits applied on top. */
export function viewDay(date: string, row: DayRow | null | undefined, queue: QueueItem[]): DayView {
  const data: Record<string, Json> = { ...(row?.data ?? {}) };
  let dayType: DayType | null = row?.day_type ?? null;
  let pending = false;
  for (const q of queue) {
    if (q.date !== date) continue;
    pending = true;
    if (q.key === DAY_TYPE_KEY) {
      dayType = (q.value as DayType | null) ?? null;
    } else if (isClearing(q.value)) {
      delete data[q.key];
    } else {
      data[q.key] = q.value;
    }
  }
  return { date, row: row ?? null, dayType, data, pending };
}

/** Retry delays after network errors and 5xx: 2 s, 5 s, 15 s, then every 60 s. */
export function retryDelay(attempt: number): number {
  const delays = [2_000, 5_000, 15_000];
  return delays[attempt] ?? 60_000;
}

export function loadQueue(storage: Storage): QueueItem[] {
  try {
    const raw = storage.getItem(QUEUE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as QueueItem[]) : [];
  } catch {
    return [];
  }
}

export function saveQueue(storage: Storage, queue: QueueItem[]): void {
  storage.setItem(QUEUE_KEY, JSON.stringify(queue));
}
