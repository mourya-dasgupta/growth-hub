import { describe, expect, it } from 'vitest';
import starter from '../../scripts/fixtures/screenshot-data.json';
import type { Habit, ScoreRule } from '../types';
import { LAYOUT_STEPS } from './habitLayout';
import { describeRule, unscoredHabits } from './rules';

// The real starter rules and habits, after both December 2026 layout steps.
const RULES = (starter.rules as unknown as ScoreRule[]).map((r) => ({ ...r, points: Number(r.points) }));
function laidOut(): Habit[] {
  let habits = starter.habits as unknown as Habit[];
  for (const step of LAYOUT_STEPS) {
    const plan = step(habits)!;
    habits = habits.map((h) => ({ ...h, ...plan.updates.find((u) => u.id === h.id)?.patch }));
    habits = [
      ...habits,
      ...plan.inserts.map((n) => ({ id: n.key, options: null, unit: null, step: null, min_value: null, max_value: null, show_when: null, archived: false, ...n }) as Habit),
    ];
  }
  return habits;
}

describe('describing the scoring rules', () => {
  const habits = laidOut();
  const by = (label: string) => describeRule(RULES.find((r) => r.label === label)!, habits);

  it('names the habits as they are called today, and flags archived ones', () => {
    expect(by('Wake by 8:00')).toBe('Woke at 08:00 or earlier');
    expect(by('Morning sunlight')).toBe('Sunlight ticked');
    expect(by('Stretching')).toBe('Bed stretching ticked');
    expect(by('Trained')).toBe('Gym, Run or Football ticked');
    expect(by('Terrace or mobility')).toBe('Terrace workout or Mobility (archived) ticked');
    expect(by('Knees')).toBe('“Knees” chosen in Worked on');
    expect(by('Sugar or dairy free')).toBe('Sugar free or Dairy free ticked');
    expect(by('Focused 3h+')).toBe('FDE + HexaHang + Other (archived) add up to 3 hrs or more');
    expect(by('Biggest win')).toBe('Biggest win written');
  });

  it('lists the habits on Today that no rule looks at', () => {
    expect(unscoredHabits(habits, RULES).map((h) => h.label)).toEqual([
      'Slept at', 'Weight', 'Sleep quality',
      'HIIT', 'Core', 'Quads', 'Distance',
      'Veg day', 'Post-meal walk', 'Caffeine', 'Junk food', 'Alcohol', 'Breakfast', 'Breakfast note', 'Lunch', 'Lunch note', 'Dinner', 'Dinner note', 'Water',
      'HH Socials', 'Social media', 'Coding', 'Personal post', 'Business post',
      'Mood', 'Energy', 'Stress', 'Productivity', 'Steps',
    ]);
  });

  it('describes a bedtime rule, where after midnight is late', () => {
    const bedtime: ScoreRule = {
      ...RULES[0]!, id: 'bed', label: 'Asleep by 23:30', points: 0.5, kind: 'bedtime_lte', habit_keys: ['sleep_time'], at_or_before: '23:30:00',
    };
    expect(describeRule(bedtime, habits)).toBe('Slept at 23:30 or earlier (after midnight counts as late)');
  });
});
