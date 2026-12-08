import { describe, expect, it } from 'vitest';
import { HABITS } from '../test/fixtures';
import { buildHabit, EMPTY_FORM } from './newHabit';

describe('Add habit', () => {
  it('slugs the key, avoids taken keys, and appends to the section', () => {
    const r = buildHabit({ ...EMPTY_FORM, label: 'Gym', section: 'Training' }, HABITS);
    expect(r.ok && r.habit).toMatchObject({ key: 'gym_2', label: 'Gym', section: 'Training', input_type: 'check', placement: 'daily', sort_order: 280 });
  });
  it('puts a new section after the others', () => {
    const r = buildHabit({ ...EMPTY_FORM, label: 'Cold shower', section: 'Recovery' }, HABITS);
    expect(r.ok && r.habit).toMatchObject({ key: 'cold_shower', sort_order: 700 });
  });
  it('defaults ratings to 1–5', () => {
    const r = buildHabit({ ...EMPTY_FORM, label: 'Calm', section: 'Evening', type: 'rating' }, HABITS);
    expect(r.ok && r.habit).toMatchObject({ min_value: 1, max_value: 5, step: 1 });
  });
  it('needs options for a select', () => {
    expect(buildHabit({ ...EMPTY_FORM, label: 'Mood word', section: 'Evening', type: 'select', options: 'ok' }, HABITS)).toEqual({
      ok: false,
      message: 'List at least two options, separated by commas.',
    });
    const r = buildHabit({ ...EMPTY_FORM, label: 'Commute', section: 'Work', type: 'select', options: 'Car, Train, Train, Walk' }, HABITS);
    expect(r.ok && r.habit.options).toEqual(['Car', 'Train', 'Walk']);
  });
  it('builds number and stepper ranges', () => {
    const n = buildHabit({ ...EMPTY_FORM, label: 'Pages', section: 'Evening', type: 'number', unit: 'pages', min: '0', max: '500' }, HABITS);
    expect(n.ok && n.habit).toMatchObject({ unit: 'pages', min_value: 0, max_value: 500, step: 1 });
    const s = buildHabit({ ...EMPTY_FORM, label: 'Sauna', section: 'Evening', type: 'stepper', unit: 'min', step: '5' }, HABITS);
    expect(s.ok && s.habit).toMatchObject({ unit: 'min', min_value: 0, max_value: null, step: 5 });
  });
  it('rejects bad input with a plain message', () => {
    expect(buildHabit({ ...EMPTY_FORM, section: 'X' }, HABITS)).toEqual({ ok: false, message: 'Give the habit a name.' });
    expect(buildHabit({ ...EMPTY_FORM, label: 'X' }, HABITS).ok).toBe(false);
    expect(buildHabit({ ...EMPTY_FORM, label: 'X', section: 'Y', type: 'number', min: '9', max: '1' }, HABITS).ok).toBe(false);
    expect(buildHabit({ ...EMPTY_FORM, label: 'X', section: 'Y', type: 'number', min: 'abc' }, HABITS).ok).toBe(false);
  });
});
