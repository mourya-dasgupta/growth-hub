import { describe, expect, it } from 'vitest';
import { habit, HABITS } from '../test/fixtures';
import { defaultDayType, groupSections, hasValue, isShown, reorder, todayLayout } from './habits';

describe('show_when', () => {
  const distance = HABITS.find((h) => h.key === 'distance_km')!;
  const focus = HABITS.find((h) => h.key === 'muscle_focus')!;
  it('hides a habit until a listed key has a value', () => {
    expect(isShown(distance, {})).toBe(false);
    expect(isShown(distance, { gym: true })).toBe(false);
    expect(isShown(distance, { running: true })).toBe(true);
    expect(isShown(focus, { gym: true })).toBe(true);
  });
  it('counts true, non-empty text, numbers and non-empty lists as values', () => {
    expect(hasValue(true)).toBe(true);
    expect(hasValue(false)).toBe(false);
    expect(hasValue(0)).toBe(true);
    expect(hasValue('  ')).toBe(false);
    expect(hasValue('x')).toBe(true);
    expect(hasValue([])).toBe(false);
    expect(hasValue(['a'])).toBe(true);
    expect(hasValue(null)).toBe(false);
    expect(hasValue(undefined)).toBe(false);
  });
  it('always shows a habit with no show_when', () => {
    expect(isShown(HABITS[0]!, {})).toBe(true);
  });
});

describe('layout', () => {
  it('orders sections by their lowest sort_order and hides archived habits', () => {
    const layout = todayLayout(HABITS, {});
    expect(layout.daily.map((s) => s.name)).toEqual(['Morning', 'Training', 'Food', 'Work & learning', 'Evening']);
    const morning = layout.daily[0]!.habits.map((h) => h.key);
    expect(morning).not.toContain('old_one');
    expect(morning[0]).toBe('sleep_time');
    expect(layout.moreCount).toBe(1);
    expect(layout.more[0]!.name).toBe('Practice');
  });
  it('groups any list of habits by section', () => {
    const g = groupSections([habit({ key: 'b', label: 'B', input_type: 'check', section: 'Y', sort_order: 5 }), habit({ key: 'a', label: 'A', input_type: 'check', section: 'X', sort_order: 9 })]);
    expect(g.map((s) => s.name)).toEqual(['Y', 'X']);
  });
});

describe('default day type', () => {
  it('is Weekend on Saturday and Sunday, WFH otherwise', () => {
    expect(defaultDayType('2026-12-05')).toBe('Weekend'); // Saturday
    expect(defaultDayType('2026-12-06')).toBe('Weekend'); // Sunday
    expect(defaultDayType('2026-12-07')).toBe('WFH'); // Monday
    expect(defaultDayType('2026-12-11')).toBe('WFH'); // Friday
  });
});

describe('reorder', () => {
  const sec = [
    habit({ key: 'a', label: 'A', input_type: 'check', sort_order: 100 }),
    habit({ key: 'b', label: 'B', input_type: 'check', sort_order: 110 }),
    habit({ key: 'c', label: 'C', input_type: 'check', sort_order: 120 }),
  ];
  it('swaps sort_order with the neighbour', () => {
    expect(reorder(sec, sec[1]!.id, -1)).toEqual([
      { id: sec[1]!.id, sort_order: 100 },
      { id: sec[0]!.id, sort_order: 110 },
    ]);
    expect(reorder(sec, sec[2]!.id, 1)).toEqual([]);
    expect(reorder(sec, sec[0]!.id, -1)).toEqual([]);
  });
  it('spreads duplicate values so the order is strict', () => {
    const dup = [
      habit({ key: 'x', label: 'X', input_type: 'check', sort_order: 50 }),
      habit({ key: 'y', label: 'Y', input_type: 'check', sort_order: 50 }),
    ];
    const out = reorder(dup, dup[1]!.id, -1);
    expect(out).toEqual([
      { id: dup[0]!.id, sort_order: 51 },
    ]);
  });
});
