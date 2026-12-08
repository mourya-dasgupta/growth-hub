import { describe, expect, it } from 'vitest';
import starter from '../../scripts/fixtures/screenshot-data.json';
import type { Habit } from '../types';
import { groupSections } from './habits';
import { LAYOUT_B_MARKER_KEY, LAYOUT_MARKER_KEY, LAYOUT_STEPS, planHabitLayout, planHabitLayoutB, type LayoutPlan } from './habitLayout';

// The 56 starter habits exactly as the migration's seed_starter creates them.
const SEED = starter.habits as unknown as Habit[];

const GRANTED = new Set([
  'label', 'section', 'placement', 'sort_order', 'archived', 'options', 'unit', 'step', 'min_value', 'max_value', 'show_when', 'polarity',
]);

function apply(habits: Habit[], plan: LayoutPlan = planHabitLayout(habits)!): Habit[] {
  let out = habits.map((h) => {
    const u = plan.updates.find((x) => x.id === h.id);
    return u ? { ...h, ...u.patch } : h;
  });
  out = [
    ...out,
    ...plan.inserts.map((n, i) => ({
      id: `new-${n.key}-${i}`, options: null, unit: null, step: null, min_value: null, max_value: null, show_when: null, archived: false, ...n,
    } as Habit)),
  ];
  return out;
}

const labels = (habits: Habit[], section: string) =>
  groupSections(habits.filter((h) => !h.archived)).find((s) => s.name === section)?.habits.map((h) => h.label);

describe('the December 2026 layout', () => {
  const after = apply(SEED);

  it('starts from the real starter set', () => {
    expect(SEED).toHaveLength(56);
  });

  it('leaves five sections, in order, with no Practice', () => {
    expect(groupSections(after.filter((h) => !h.archived)).map((s) => s.name)).toEqual([
      'Morning', 'Training', 'Nutrition', 'Productivity', 'Evening',
    ]);
  });

  it('lays out each section as asked', () => {
    expect(labels(after, 'Morning')).toEqual([
      'Slept at', 'Woke at', 'Weight', 'Sleep quality', 'Sunlight', 'Bed stretching', 'Meditation', 'Deep breathing',
    ]);
    expect(labels(after, 'Training')).toEqual([
      'Gym', 'Run', 'Football', 'Terrace workout', 'HIIT', 'Face exercises', 'Vocal training', 'Worked on', 'Workout', 'Distance',
    ]);
    expect(labels(after, 'Nutrition')).toEqual([
      'Protein goal', 'Veg day', 'Sugar free', 'Dairy free', 'Caffeine', 'Junk food', 'Alcohol',
      'Breakfast', 'Breakfast note', 'Lunch', 'Lunch note', 'Dinner', 'Dinner note', 'Water',
    ]);
    expect(labels(after, 'Productivity')).toEqual([
      'FDE', 'HexaHang', 'HH Socials', 'Other', 'Social media', 'Coding', 'Book reading', 'Podcast', 'Personal post', 'Business post',
    ]);
    expect(labels(after, 'Evening')).toEqual(['Mood', 'Energy', 'Stress', 'Steps', 'Nap', 'Biggest win']);
  });

  it('archives the "More" habits, Vitamins and Mobility, and leaves nothing placed under More', () => {
    expect(after.filter((h) => h.archived).map((h) => h.key).sort()).toEqual([
      'biggest_challenge', 'energise_drill', 'focus_rating', 'indoor_sport', 'mobility', 'music', 'post_meal_walk',
      'productivity_rating', 'startup_stories', 'vitamins',
    ]);
    expect(after.some((h) => h.placement === 'more')).toBe(false);
  });

  it('shows hours in brackets and lets HIIT reveal the workout details', () => {
    expect(after.filter((h) => h.section === 'Productivity' && h.input_type === 'stepper').map((h) => h.unit)).toEqual([
      'hrs', 'hrs', 'hrs', 'hrs',
    ]);
    expect(after.find((h) => h.key === 'muscle_focus')!.show_when).toContain('hiit');
    expect(after.find((h) => h.key === 'workout_min')!.show_when).toContain('hiit');
  });

  it('never changes a key or a type, and uses only columns the app may write', () => {
    const plan = planHabitLayout(SEED)!;
    for (const u of plan.updates) for (const col of Object.keys(u.patch)) expect(GRANTED.has(col)).toBe(true);
    expect(after.filter((h) => SEED.some((s) => s.id === h.id)).every((h) => {
      const s = SEED.find((x) => x.id === h.id)!;
      return s.key === h.key && s.input_type === h.input_type;
    })).toBe(true);
    expect(plan.inserts.at(-1)!.key).toBe(LAYOUT_MARKER_KEY);
  });

  it('runs once', () => {
    expect(planHabitLayout(after)).toBeNull();
  });

  it('keeps the owner’s own renames', () => {
    const renamed = SEED.map((h) => (h.key === 'morning_sunlight' ? { ...h, label: 'Sun on face' } : h));
    const plan = planHabitLayout(renamed)!;
    expect(plan.updates.find((u) => u.key === 'morning_sunlight')?.patch.label).toBeUndefined();
  });

  it('leaves accounts that never had the starter set alone', () => {
    expect(planHabitLayout(SEED.filter((h) => h.key !== 'morning_sunlight'))).toBeNull();
  });
});

describe('the second December 2026 step', () => {
  const afterA = apply(SEED);
  const afterB = apply(afterA, planHabitLayoutB(afterA)!);

  it('waits for the first step', () => {
    expect(planHabitLayoutB(SEED)).toBeNull();
  });

  it('drops Nap, Workout and Other; brings back Productivity and Post-meal walk; adds Core and Quads', () => {
    expect(labels(afterB, 'Training')).toEqual([
      'Gym', 'Run', 'Football', 'Terrace workout', 'HIIT', 'Core', 'Quads', 'Face exercises', 'Vocal training', 'Worked on', 'Distance',
    ]);
    expect(labels(afterB, 'Nutrition')).toEqual([
      'Protein goal', 'Veg day', 'Sugar free', 'Dairy free', 'Post-meal walk', 'Caffeine', 'Junk food', 'Alcohol',
      'Breakfast', 'Breakfast note', 'Lunch', 'Lunch note', 'Dinner', 'Dinner note', 'Water',
    ]);
    expect(labels(afterB, 'Productivity')).toEqual([
      'FDE', 'HexaHang', 'HH Socials', 'Social media', 'Coding', 'Book reading', 'Podcast', 'Personal post', 'Business post',
    ]);
    expect(labels(afterB, 'Evening')).toEqual(['Mood', 'Energy', 'Stress', 'Productivity', 'Steps', 'Biggest win']);
    expect(labels(afterB, 'Morning')).toEqual(labels(afterA, 'Morning'));
  });

  it('leaves eleven habits archived and lets Core and Quads reveal "Worked on"', () => {
    expect(afterB.filter((h) => h.archived).map((h) => h.key).sort()).toEqual([
      'biggest_challenge', 'energise_drill', 'focus_other_hrs', 'focus_rating', 'indoor_sport', 'mobility', 'music', 'nap',
      'startup_stories', 'vitamins', 'workout_min',
    ]);
    expect(afterB.find((h) => h.key === 'muscle_focus')!.show_when).toEqual(expect.arrayContaining(['hiit', 'core', 'quads']));
  });

  it('ends with its marker, uses only granted columns, and runs once', () => {
    const plan = planHabitLayoutB(afterA)!;
    expect(plan.inserts.at(-1)!.key).toBe(LAYOUT_B_MARKER_KEY);
    for (const u of plan.updates) for (const col of Object.keys(u.patch)) expect(GRANTED.has(col)).toBe(true);
    expect(planHabitLayoutB(afterB)).toBeNull();
    expect(LAYOUT_STEPS.map((step) => step(afterB))).toEqual([null, null]);
  });
});
