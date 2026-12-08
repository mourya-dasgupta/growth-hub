import { vi } from 'vitest';
import type { Habit } from '../types';
import type { Api } from '../lib/api';
import type { QueueItem } from '../lib/queue';
import type { SendResult } from '../lib/sync';

/** An Api whose send() never resolves until told to, so tests can look at queued state. */
export function fakeApi(overrides: Partial<Api> = {}): Api & { sent: QueueItem[] } {
  const sent: QueueItem[] = [];
  const api: Api & { sent: QueueItem[] } = {
    sent,
    getSession: vi.fn(async () => ({ userId: 'u1', email: 'owner@example.test' })),
    onSignedOut: vi.fn(),
    signIn: vi.fn(async () => ({ ok: true as const, value: { userId: 'u1', email: 'owner@example.test' } })),
    signOut: vi.fn(async () => {}),
    bootstrap: vi.fn(async () => ({ ok: true as const, value: {} })),
    loadHabits: vi.fn(async () => ({ ok: true as const, value: [] })),
    loadRules: vi.fn(async () => ({ ok: true as const, value: [] })),
    loadDays: vi.fn(async () => ({ ok: true as const, value: [] })),
    loadLatestDays: vi.fn(async () => ({ ok: true as const, value: [] })),
    loadDay: vi.fn(async () => ({ ok: true as const, value: null })),
    send: vi.fn((item: QueueItem) => {
      sent.push(item);
      return new Promise<SendResult>(() => {});
    }),
    updateHabit: vi.fn(async (id: string, patch) => ({ ok: true as const, value: { id, ...patch } as Habit })),
    addHabit: vi.fn(async (habit) => ({ ok: true as const, value: { id: `new-${habit.key}`, ...habit } as Habit })),
    ...overrides,
  };
  return api;
}
