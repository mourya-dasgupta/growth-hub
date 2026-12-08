// The owner's December 2026 layout (DECISIONS.md, "Leaner Today"): fewer habits,
// renamed sections, no "More" group. Applied once per account by the app itself,
// through the same column grants Settings uses: labels, sections, order, units,
// show_when, archive, and two new habits. Keys never change (CLAUDE.md rule 4),
// day data is never touched, and everything is undoable in Settings.
import type { Habit } from '../types';
import type { HabitPatch, NewHabit } from './api';

/** Exists once the layout has been applied; keys can't be deleted, so it's permanent. */
export const LAYOUT_MARKER_KEY = 'hiit';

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
