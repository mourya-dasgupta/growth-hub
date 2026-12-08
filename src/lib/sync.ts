// Sends queued edits to the server in order, with retries. Knows nothing about React.
import type { DayRow, Json } from '../types';
import { classify, isNetworkError, type AppError } from './errors';
import { enqueue, loadQueue, nextSeq, retryDelay, saveQueue, settle, type QueueItem } from './queue';

export type SendResult = { ok: true; row: DayRow | null } | { ok: false; error: AppError };

export interface FailedEdit {
  at: number;
  item: QueueItem;
  error: AppError;
  dropped: boolean; // true: the server rejected it and it was removed from the queue
}

export interface SyncState {
  queue: QueueItem[];
  /** auth: waiting for sign-in · blocked: an unexpected error stopped the queue */
  halted: null | 'auth' | 'blocked';
  /** The last attempt failed for lack of a connection. */
  networkDown: boolean;
  attempt: number;
  failures: FailedEdit[];
  lastSyncedAt: number | null;
}

export interface SyncDeps {
  send: (item: QueueItem) => Promise<SendResult>;
  storage: Storage;
  onRow: (date: string, row: DayRow | null) => void;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  now?: () => number;
}

export class Syncer {
  private deps: Required<SyncDeps>;
  private running = false;
  private again = false;
  private timer: unknown = null;
  private listeners = new Set<() => void>();
  state: SyncState;

  constructor(deps: SyncDeps) {
    this.deps = {
      setTimer: (fn, ms) => setTimeout(fn, ms),
      clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
      now: () => Date.now(),
      ...deps,
    };
    this.state = {
      queue: loadQueue(deps.storage),
      halted: null,
      networkDown: false,
      attempt: 0,
      failures: [],
      lastSyncedAt: null,
    };
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  private set(patch: Partial<SyncState>) {
    this.state = { ...this.state, ...patch };
    if ('queue' in patch) saveQueue(this.deps.storage, this.state.queue);
    for (const fn of this.listeners) fn();
  }

  /** Queue an edit and try to send it straight away. */
  add(date: string, key: string, value: Json): void {
    const q = enqueue(this.state.queue, date, key, value, nextSeq(this.state.queue));
    this.set({ queue: q });
    void this.flush();
  }

  /** Send everything waiting, in order. Safe to call at any time. */
  async flush(): Promise<void> {
    if (this.running) {
      this.again = true;
      return;
    }
    if (this.state.halted) return;
    if (this.timer !== null) {
      this.deps.clearTimer(this.timer);
      this.timer = null;
    }
    this.running = true;
    try {
      for (;;) {
        const item = this.state.queue[0];
        if (!item) break;
        const res = await this.deps.send(item);
        if (res.ok) {
          this.deps.onRow(item.date, res.row);
          this.set({
            queue: settle(this.state.queue, item),
            attempt: 0,
            networkDown: false,
            lastSyncedAt: this.deps.now(),
          });
          continue;
        }
        const action = classify(res.error);
        if (action === 'drop') {
          this.set({
            queue: settle(this.state.queue, item),
            networkDown: false,
            failures: [...this.state.failures, { at: this.deps.now(), item, error: res.error, dropped: true }],
          });
          continue;
        }
        if (action === 'retry') {
          const attempt = this.state.attempt;
          this.set({ attempt: attempt + 1, networkDown: isNetworkError(res.error) });
          this.timer = this.deps.setTimer(() => {
            this.timer = null;
            void this.flush();
          }, retryDelay(attempt));
          break;
        }
        if (action === 'auth') {
          this.set({ halted: 'auth' });
          break;
        }
        this.set({
          halted: 'blocked',
          failures: [...this.state.failures, { at: this.deps.now(), item, error: res.error, dropped: false }],
        });
        break;
      }
    } finally {
      this.running = false;
    }
    if (this.again) {
      this.again = false;
      if (this.timer === null) await this.flush();
    }
  }

  /** After signing in again, or when the owner taps "Try again". */
  resume(): void {
    this.set({ halted: null, attempt: 0 });
    void this.flush();
  }

  /** Remove the edit that stopped the queue (after an unexpected error), then carry on. */
  discardFirst(): void {
    this.set({ queue: this.state.queue.slice(1), halted: null });
    void this.flush();
  }

  dismissFailures(): void {
    this.set({ failures: [] });
  }

  /** Forget everything waiting (sign-out). */
  clear(): void {
    if (this.timer !== null) this.deps.clearTimer(this.timer);
    this.timer = null;
    this.set({ queue: [], halted: null, failures: [], attempt: 0, networkDown: false });
  }

  pendingFor(date: string): boolean {
    return this.state.queue.some((q) => q.date === date);
  }
}
