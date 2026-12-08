import type { Habit, InputType, Polarity } from '../types';
import type { NewHabit } from './api';
import { uniqueKey } from './slug';

export const ADDABLE_TYPES: InputType[] = ['check', 'number', 'stepper', 'rating', 'select', 'text', 'time'];

export interface HabitForm {
  label: string;
  section: string;
  type: InputType;
  polarity: Polarity;
  unit: string;
  options: string;
  min: string;
  max: string;
  step: string;
}

export const EMPTY_FORM: HabitForm = {
  label: '',
  section: '',
  type: 'check',
  polarity: 'good',
  unit: '',
  options: '',
  min: '',
  max: '',
  step: '',
};

const num = (s: string): number | null => {
  const t = s.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};

/** Turn the Add habit form into a row to insert, or say what's wrong with it. */
export function buildHabit(f: HabitForm, habits: Habit[]): { ok: true; habit: NewHabit } | { ok: false; message: string } {
  const label = f.label.trim();
  const section = f.section.trim();
  if (!label) return { ok: false, message: 'Give the habit a name.' };
  if (label.length > 60) return { ok: false, message: 'Names are limited to 60 characters.' };
  if (!section) return { ok: false, message: 'Choose a section, or type a new one.' };
  if (section.length > 40) return { ok: false, message: 'Section names are limited to 40 characters.' };

  const inSection = habits.filter((h) => h.section === section);
  const sort_order = inSection.length
    ? Math.max(...inSection.map((h) => h.sort_order)) + 10
    : Math.ceil((Math.max(0, ...habits.map((h) => h.sort_order)) + 1) / 100) * 100;

  const habit: NewHabit = {
    key: uniqueKey(label, habits.map((h) => h.key)),
    label,
    section,
    input_type: f.type,
    placement: 'daily',
    sort_order,
    polarity: f.polarity,
  };

  const min = num(f.min);
  const max = num(f.max);
  const step = num(f.step);
  if ([min, max, step].some((v) => Number.isNaN(v))) return { ok: false, message: 'Range and step must be numbers.' };
  if (min !== null && max !== null && min > max) return { ok: false, message: 'The minimum must not be above the maximum.' };
  if (step !== null && step <= 0) return { ok: false, message: 'The step must be above zero.' };
  const unit = f.unit.trim() || null;

  switch (f.type) {
    case 'number':
      Object.assign(habit, { unit, min_value: min, max_value: max, step: step ?? 1 });
      break;
    case 'stepper':
      Object.assign(habit, { unit, min_value: min ?? 0, max_value: max, step: step ?? 1 });
      break;
    case 'rating': {
      const lo = min ?? 1;
      const hi = max ?? 5;
      if (!Number.isInteger(lo) || !Number.isInteger(hi)) return { ok: false, message: 'A rating range uses whole numbers.' };
      if (hi - lo > 10) return { ok: false, message: 'A rating can have at most 11 steps.' };
      Object.assign(habit, { min_value: lo, max_value: hi, step: 1 });
      break;
    }
    case 'select': {
      const options = [...new Set(f.options.split(',').map((o) => o.trim()).filter(Boolean))];
      if (options.length < 2) return { ok: false, message: 'List at least two options, separated by commas.' };
      Object.assign(habit, { options });
      break;
    }
    default:
      break;
  }
  return { ok: true, habit };
}
