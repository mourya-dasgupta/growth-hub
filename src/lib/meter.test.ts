import { describe, expect, it } from 'vitest';
import { breakdown, RULES } from '../test/fixtures';
import { emptyBreakdown, formatPoints, formatScore, openLine, pointsFor, rulesOn, segments } from './meter';

describe('meter from a breakdown', () => {
  it('fills, half-fills and empties slots from the server’s met flags', () => {
    const b = breakdown(['Wake by 8:00', 'Morning sunlight', 'Trained', 'Knees', 'Terrace or mobility', 'Protein goal']);
    expect(segments(b)).toEqual(['full', 'half', 'empty', 'full', 'full', 'empty', 'half', 'empty', 'empty', 'empty']);
  });

  it('is ten empty segments with no rules or nothing met', () => {
    expect(segments([])).toHaveLength(10);
    expect(segments(breakdown([])).every((s) => s === 'empty')).toBe(true);
  });

  it('lists open rules, or says Full day.', () => {
    const all = RULES.map((r) => r.label);
    expect(openLine(breakdown(all))).toBe('Full day.');
    expect(openLine(breakdown(all.filter((l) => l !== 'Stretching' && l !== 'Biggest win')))).toBe('open: Stretching · Biggest win');
  });

  it('formats the server score with a decimal only when needed', () => {
    expect(formatScore(7.5)).toBe('7.5');
    expect(formatScore(7)).toBe('7');
    expect(formatScore('10.0')).toBe('10');
    expect(formatScore(null)).toBe('0');
  });

  it('formats points as ½ and 1', () => {
    expect(formatPoints(0.5)).toBe('½');
    expect(formatPoints(1)).toBe('1');
    expect(formatPoints(1.5)).toBe('1½');
  });
});

describe('rules for a date', () => {
  const dated = [
    { ...RULES[0]!, id: 'old', label: 'Wake by 8:00', effective_to: '2026-12-19' },
    { ...RULES[0]!, id: 'new', label: 'Wake by 7:30', effective_from: '2026-12-20' },
  ];
  it('uses the rules in force on that date', () => {
    expect(rulesOn(dated, '2026-12-19').map((r) => r.id)).toEqual(['old']);
    expect(rulesOn(dated, '2026-12-20').map((r) => r.id)).toEqual(['new']);
  });
  it('builds an empty meter for a day with no row', () => {
    const b = emptyBreakdown(RULES, '2026-12-08');
    expect(b).toHaveLength(15);
    expect(b.every((x) => !x.met)).toBe(true);
    expect(openLine(b).startsWith('open: Wake by 8:00 · ')).toBe(true);
  });
  it('finds the points a chip scores', () => {
    expect(pointsFor(RULES, '2026-12-08', 'stretching')).toBe(0.5);
    expect(pointsFor(RULES, '2026-12-08', 'gym')).toBe(1);
    expect(pointsFor(RULES, '2026-12-08', 'junk_food')).toBeNull();
    expect(pointsFor(RULES, '2026-12-08', 'muscle_focus', 'Knees')).toBe(0.5);
    expect(pointsFor(RULES, '2026-12-08', 'muscle_focus', 'Legs')).toBeNull();
  });
});
