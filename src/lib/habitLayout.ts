// The owner's December 2026 layout changes (DECISIONS.md 42 and 46): fewer habits,
// renamed sections, no "More" group. Each step is applied once per account by the
// app itself, through the same column grants Settings uses: labels, sections,
// order, units, show_when, archive, and new habits. Keys never change (CLAUDE.md
// rule 4), day data is never touched, and every step can be undone (unarchive,
// rename). Each step's last insert is its marker: once that habit exists, the
// step is done.
import type { Habit } from '../types';
import type { HabitPatch, NewHabit } from './api';

/** Exists once the first step has been applied; keys can't be deleted, so it's permanent. */
export const LAYOUT_MARKER_KEY = 'hiit';
/** Exists once the second step has been applied. */
export const LAYOUT_B_MARKER_KEY = 'quads';

export interface LayoutPlan {
  updates: { id: string; key: string; patch: HabitPatch }[];
  inserts: NewHabit[];
}

/** Label changes, made only while the habit still has its starter label. */
const RENAMES: Record<string, [from: string, to: string]> = {
  morning_sunlight: ['Morning sunlight', 'Sunlight'],
  stretching: ['Stretching', 'Bed stretching'],
  running: ['Running', 'Run'],
  focus_fde_hrs: ['Focused · FDE', 'FDE'],
  focus_hexahang_hrs: ['Focused · HexaHang', 'HexaHang'],
  focus_other_hrs: ['Focused · other', 'Other'],
};

/** Section renames, for every habit still in the old section. */
const SECTION_RENAMES: Record<string, string> = {
  Food: 'Nutrition',
  'Work & learning': 'Productivity',
};

/** Starter habits to archive (as well as everything that was under "More"). */
const ARCHIVE = ['vitamins', 'mobility'];

/** Face exercises and vocal training join Training; Practice goes away. */
const MOVES: Record<string, [fromSection: string, toSection: string]> = {
  face_exercises: ['Practice', 'Training'],
  vocal_training: ['Practice', 'Training'],
};

/** New order: nutrition ticks above the meals, weight beside the sleep times, hours together. */
const ORDER: Record<string, number> = {
  weight_kg: 115,
  hiit: 235,
  face_exercises: 241,
  vocal_training: 242,
  protein_goal: 400,
  veg_day: 402,
  sugar_free: 404,
  dairy_free: 406,
  caffeine: 408,
  junk_food: 410,
  alcohol: 412,
  breakfast: 420,
  breakfast_note: 421,
  lunch: 422,
  lunch_note: 423,
  dinner: 424,
  dinner_note: 425,
  water_l: 430,
  hh_socials_hrs: 515,
  social_min: 525,
};

const HOURS_KEYS = ['focus_fde_hrs', 'focus_hexahang_hrs', 'focus_other_hrs'];

export function planHabitLayout(habits: Habit[]): LayoutPlan | null {
  const keys = new Set(habits.map((h) => h.key));
  if (keys.has(LAYOUT_MARKER_KEY)) return null;
  if (!keys.has('morning_sunlight') || !keys.has('focus_fde_hrs')) return null; // not the starter set

  const updates: LayoutPlan['updates'] = [];
  for (const h of habits) {
    const patch: HabitPatch = {};
    const rename = RENAMES[h.key];
    if (rename && h.label === rename[0]) patch.label = rename[1];

    const move = MOVES[h.key];
    if (move && h.section === move[0]) patch.section = move[1];
    const newSection = SECTION_RENAMES[h.section];
    if (newSection && !patch.section) patch.section = newSection;

    if (!h.archived && (h.placement === 'more' || ARCHIVE.includes(h.key))) patch.archived = true;
    // "More" is gone; nothing should be left placed there.
    if (h.placement === 'more') patch.placement = 'daily';

    const order = ORDER[h.key];
    if (order !== undefined && h.sort_order !== order) patch.sort_order = order;

    if (HOURS_KEYS.includes(h.key) && h.unit === 'h') patch.unit = 'hrs';

    // HIIT is a training, so it reveals "Worked on" and "Workout" like the others.
    if ((h.key === 'muscle_focus' || h.key === 'workout_min') && h.show_when && !h.show_when.includes('hiit')) {
      patch.show_when = [...h.show_when, 'hiit'];
    }

    if (Object.keys(patch).length > 0) updates.push({ id: h.id, key: h.key, patch });
  }

  const inserts: NewHabit[] = [];
  if (!keys.has('hh_socials_hrs')) {
    inserts.push({
      key: 'hh_socials_hrs',
      label: 'HH Socials',
      section: 'Productivity',
      input_type: 'stepper',
      unit: 'hrs',
      step: 0.5,
      min_value: 0,
      max_value: 16,
      placement: 'daily',
      sort_order: ORDER.hh_socials_hrs!,
      polarity: 'good',
    });
  }
  // Last, so the marker only exists once everything above has been saved.
  inserts.push({
    key: LAYOUT_MARKER_KEY,
    label: 'HIIT',
    section: 'Training',
    input_type: 'check',
    placement: 'daily',
    sort_order: ORDER.hiit!,
    polarity: 'good',
  });
  return { updates, inserts };
}

// ---- Second step (8 Dec 2026, later): drop Nap, Workout and Other hours; bring back
// Productivity (Evening) and Post-meal walk (Nutrition); add Core and Quads to Training.

const ARCHIVE_B = ['nap', 'workout_min', 'focus_other_hrs'];
const RESTORE_B: Record<string, { section: string; sort_order: number }> = {
  productivity_rating: { section: 'Evening', sort_order: 625 }, // after Stress
  post_meal_walk: { section: 'Nutrition', sort_order: 407 }, // with the good ticks, before Caffeine
};
const NEW_TRAININGS = ['core', 'quads'];

export function planHabitLayoutB(habits: Habit[]): LayoutPlan | null {
  const keys = new Set(habits.map((h) => h.key));
  if (keys.has(LAYOUT_B_MARKER_KEY)) return null;
  if (!keys.has(LAYOUT_MARKER_KEY)) return null; // the first step comes first

  const updates: LayoutPlan['updates'] = [];
  for (const h of habits) {
    const patch: HabitPatch = {};
    if (ARCHIVE_B.includes(h.key) && !h.archived) patch.archived = true;
    const restore = RESTORE_B[h.key];
    if (restore) {
      if (h.archived) patch.archived = false;
      if (h.placement !== 'daily') patch.placement = 'daily';
      if (h.section !== restore.section) patch.section = restore.section;
      if (h.sort_order !== restore.sort_order) patch.sort_order = restore.sort_order;
    }
    // Core and Quads are trainings too, so they reveal "Worked on".
    if (h.key === 'muscle_focus' && h.show_when) {
      const missing = NEW_TRAININGS.filter((k) => !h.show_when!.includes(k));
      if (missing.length) patch.show_when = [...h.show_when, ...missing];
    }
    if (Object.keys(patch).length > 0) updates.push({ id: h.id, key: h.key, patch });
  }

  const inserts: NewHabit[] = [];
  const training = (key: string, label: string, sort_order: number): NewHabit => ({
    key,
    label,
    section: 'Training',
    input_type: 'check',
    placement: 'daily',
    sort_order,
    polarity: 'good',
  });
  if (!keys.has('core')) inserts.push(training('core', 'Core', 236));
  // Last, so the marker only exists once everything above has been saved.
  inserts.push(training(LAYOUT_B_MARKER_KEY, 'Quads', 237));
  return { updates, inserts };
}

/** Every layout step, oldest first. The app applies each missing one in turn. */
export const LAYOUT_STEPS: ((habits: Habit[]) => LayoutPlan | null)[] = [planHabitLayout, planHabitLayoutB];
