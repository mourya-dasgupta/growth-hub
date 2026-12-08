// Made-up fixture data for tests and screenshots. Never real data.
import type { BreakdownItem, DayRow, Habit, ScoreRule } from '../types';

let n = 0;
export function habit(p: Partial<Habit> & Pick<Habit, 'key' | 'label' | 'input_type'>): Habit {
  n += 1;
  return {
    id: `h${n}`,
    section: 'Morning',
    options: null,
    unit: null,
    step: null,
    min_value: null,
    max_value: null,
    show_when: null,
    polarity: 'good',
    placement: 'daily',
    sort_order: n * 10,
    archived: false,
    ...p,
  };
}

export const HABITS: Habit[] = [
  habit({ key: 'sleep_time', label: 'Slept at', input_type: 'time', polarity: 'neutral', sort_order: 100 }),
  habit({ key: 'wake_time', label: 'Woke at', input_type: 'time', polarity: 'neutral', sort_order: 110 }),
  habit({ key: 'sleep_quality', label: 'Sleep quality', input_type: 'rating', min_value: 1, max_value: 5, step: 1, sort_order: 120 }),
  habit({ key: 'weight_kg', label: 'Weight', input_type: 'number', unit: 'kg', step: 0.1, min_value: 30, max_value: 250, polarity: 'neutral', sort_order: 130 }),
  habit({ key: 'morning_sunlight', label: 'Morning sunlight', input_type: 'check', sort_order: 140 }),
  habit({ key: 'stretching', label: 'Stretching', input_type: 'check', sort_order: 150 }),
  habit({ key: 'gym', label: 'Gym', input_type: 'check', section: 'Training', sort_order: 200 }),
  habit({ key: 'running', label: 'Running', input_type: 'check', section: 'Training', sort_order: 210 }),
  habit({
    key: 'muscle_focus',
    label: 'Worked on',
    input_type: 'multi',
    section: 'Training',
    options: ['Legs', 'Core', 'Knees'],
    show_when: ['gym', 'running'],
    polarity: 'neutral',
    sort_order: 250,
  }),
  habit({ key: 'distance_km', label: 'Distance', input_type: 'number', section: 'Training', unit: 'km', step: 0.1, min_value: 0, max_value: 100, show_when: ['running'], sort_order: 270 }),
  habit({ key: 'breakfast', label: 'Breakfast', input_type: 'select', section: 'Food', options: ['Skipped', 'Light', 'Normal', 'Heavy'], polarity: 'neutral', sort_order: 400 }),
  habit({ key: 'junk_food', label: 'Junk food', input_type: 'check', section: 'Food', polarity: 'bad', sort_order: 480 }),
  habit({ key: 'water_l', label: 'Water', input_type: 'stepper', section: 'Food', unit: 'L', step: 0.25, min_value: 0, max_value: 10, sort_order: 495 }),
  habit({ key: 'focus_fde_hrs', label: 'Focused · FDE', input_type: 'stepper', section: 'Work & learning', unit: 'h', step: 0.5, min_value: 0, max_value: 16, sort_order: 500 }),
  habit({ key: 'biggest_win', label: 'Biggest win', input_type: 'text', section: 'Evening', sort_order: 650 }),
  habit({ key: 'music', label: 'Music', input_type: 'check', section: 'Practice', placement: 'more', sort_order: 320 }),
  habit({ key: 'old_one', label: 'Old habit', input_type: 'check', section: 'Morning', archived: true, sort_order: 190 }),
];

function rule(p: Partial<ScoreRule> & Pick<ScoreRule, 'meter_slot' | 'label' | 'points' | 'kind' | 'habit_keys'>): ScoreRule {
  n += 1;
  return {
    id: `r${n}`,
    threshold: null,
    at_or_before: null,
    option_value: null,
    effective_from: '2000-01-01',
    effective_to: null,
    ...p,
  };
}

export const RULES: ScoreRule[] = [
  rule({ meter_slot: 1, label: 'Wake by 8:00', points: 1, kind: 'time_lte', habit_keys: ['wake_time'], at_or_before: '08:00:00' }),
  rule({ meter_slot: 2, label: 'Morning sunlight', points: 0.5, kind: 'any_true', habit_keys: ['morning_sunlight'] }),
  rule({ meter_slot: 2, label: 'Stretching', points: 0.5, kind: 'any_true', habit_keys: ['stretching'] }),
  rule({ meter_slot: 3, label: 'Meditation', points: 0.5, kind: 'any_true', habit_keys: ['meditation'] }),
  rule({ meter_slot: 3, label: 'Deep breathing', points: 0.5, kind: 'any_true', habit_keys: ['deep_breathing'] }),
  rule({ meter_slot: 4, label: 'Trained', points: 1, kind: 'any_true', habit_keys: ['gym', 'running', 'football'] }),
  rule({ meter_slot: 5, label: 'Terrace or mobility', points: 0.5, kind: 'any_true', habit_keys: ['terrace_workout', 'mobility'] }),
  rule({ meter_slot: 5, label: 'Knees', points: 0.5, kind: 'option_selected', habit_keys: ['muscle_focus'], option_value: 'Knees' }),
  rule({ meter_slot: 6, label: 'Face exercises', points: 0.5, kind: 'any_true', habit_keys: ['face_exercises'] }),
  rule({ meter_slot: 6, label: 'Vocal training', points: 0.5, kind: 'any_true', habit_keys: ['vocal_training'] }),
  rule({ meter_slot: 7, label: 'Protein goal', points: 0.5, kind: 'any_true', habit_keys: ['protein_goal'] }),
  rule({ meter_slot: 7, label: 'Sugar or dairy free', points: 0.5, kind: 'any_true', habit_keys: ['sugar_free', 'dairy_free'] }),
  rule({ meter_slot: 8, label: 'Book or podcast', points: 1, kind: 'any_true', habit_keys: ['book_reading', 'podcast'] }),
  rule({ meter_slot: 9, label: 'Focused 3h+', points: 1, kind: 'sum_gte', habit_keys: ['focus_fde_hrs'], threshold: 3 }),
  rule({ meter_slot: 10, label: 'Biggest win', points: 1, kind: 'text_present', habit_keys: ['biggest_win'] }),
];

/** A breakdown as the server would send it, with the given labels met. */
export function breakdown(met: string[]): BreakdownItem[] {
  return RULES.map((r) => ({ slot: r.meter_slot, label: r.label, points: r.points, met: met.includes(r.label) }));
}

export function dayRow(log_date: string, data: DayRow['data'], met: string[] = [], score = 0): DayRow {
  return { log_date, day_type: 'WFH', data, score, score_breakdown: breakdown(met) };
}
