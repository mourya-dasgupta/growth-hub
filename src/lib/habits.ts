import type { DayType, Habit, Json } from '../types';
import { weekdayIndex } from './dates';

/** Whether a value counts as filled: true, non-empty text, a number, or a non-empty list. */
export function hasValue(v: Json | undefined): boolean {
  if (v === true) return true;
  if (typeof v === 'number') return Number.isFinite(v);
  if (typeof v === 'string') return v.trim() !== '';
  if (Array.isArray(v)) return v.length > 0;
  return false;
}

/** show_when: render a habit only once any listed key has a value. */
export function isShown(habit: Habit, data: Record<string, Json>): boolean {
  if (!habit.show_when || habit.show_when.length === 0) return true;
  return habit.show_when.some((k) => hasValue(data[k]));
}

export interface Section {
  name: string;
  habits: Habit[];
}

/** Sections in the order of their lowest sort_order; habits within in sort_order. */
export function groupSections(habits: Habit[]): Section[] {
  const sorted = [...habits].sort((a, b) => a.sort_order - b.sort_order || a.label.localeCompare(b.label));
  const map = new Map<string, Habit[]>();
  for (const h of sorted) {
    const list = map.get(h.section);
    if (list) list.push(h);
    else map.set(h.section, [h]);
  }
  return [...map.entries()].map(([name, list]) => ({ name, habits: list }));
}

/** The Today layout: every visible, non-archived habit, by section. ("More" was removed, Dec 2026.) */
export function todayLayout(habits: Habit[], data: Record<string, Json>): Section[] {
  return groupSections(habits.filter((h) => !h.archived && isShown(h, data)));
}

export type Block =
  | { kind: 'chips'; habits: Habit[] }
  | { kind: 'tiles'; habits: Habit[]; cols: 2 | 3 }
  | { kind: 'row'; habit: Habit };

const TILE_TYPES = new Set(['time', 'number', 'stepper']);

/**
 * How a section is drawn: neighbouring ticks share a row of chips; neighbouring
 * times, numbers and steppers share a grid of tiles (three across, or two when a
 * stepper needs the room); everything else gets a row of its own.
 */
export function blocks(habits: Habit[]): Block[] {
  const out: Block[] = [];
  for (const h of habits) {
    const last = out[out.length - 1];
    if (h.input_type === 'check') {
      if (last?.kind === 'chips') last.habits.push(h);
      else out.push({ kind: 'chips', habits: [h] });
    } else if (TILE_TYPES.has(h.input_type)) {
      if (last?.kind === 'tiles') last.habits.push(h);
      else out.push({ kind: 'tiles', habits: [h], cols: 3 });
    } else {
      out.push({ kind: 'row', habit: h });
    }
  }
  for (const b of out) if (b.kind === 'tiles' && b.habits.some((h) => h.input_type === 'stepper')) b.cols = 2;
  return out;
}

/** How many of a section's habits have a value, for the card's "3/8". */
export function filledCount(habits: Habit[], data: Record<string, Json>): number {
  return habits.filter((h) => hasValue(data[h.key])).length;
}

/** Weekend on Saturday and Sunday, WFH otherwise. */
export function defaultDayType(date: string): DayType {
  const d = weekdayIndex(date);
  return d === 0 || d === 6 ? 'Weekend' : 'WFH';
}

/** Whether a value sent to set_entry clears the field. */
export function isClearing(v: Json | undefined): boolean {
  return v === null || v === undefined || v === false || v === '' || (Array.isArray(v) && v.length === 0);
}

/**
 * New sort_order values after moving one habit up or down within its section.
 * Reuses the section's existing values in order, so the section keeps its place
 * among the others; duplicates are spread so the order is strict.
 * Returns only the habits whose sort_order changes.
 */
export function reorder(section: Habit[], id: string, dir: -1 | 1): { id: string; sort_order: number }[] {
  const list = [...section].sort((a, b) => a.sort_order - b.sort_order || a.label.localeCompare(b.label));
  const i = list.findIndex((h) => h.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return [];
  const values = list.map((h) => h.sort_order);
  for (let k = 1; k < values.length; k++) {
    const prev = values[k - 1] ?? 0;
    if ((values[k] ?? 0) <= prev) values[k] = prev + 1;
  }
  const moved = [...list];
  const tmp = moved[i]!;
  moved[i] = moved[j]!;
  moved[j] = tmp;
  return moved
    .map((h, k) => ({ id: h.id, sort_order: values[k] ?? 0, old: h.sort_order }))
    .filter((x) => x.sort_order !== x.old)
    .map(({ id: hid, sort_order }) => ({ id: hid, sort_order }));
}
