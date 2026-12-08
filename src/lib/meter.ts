// The meter only displays what the server decided (CLAUDE.md rule 3). It reads
// `met` from the row's score_breakdown; it never decides whether a rule is met.
import type { BreakdownItem, DayRow, ScoreRule } from '../types';

export type Segment = 'full' | 'half' | 'empty';

export const METER_SLOTS = 10;

/** The rules in force on a date. */
export function rulesOn(rules: ScoreRule[], date: string): ScoreRule[] {
  return rules.filter((r) => r.effective_from <= date && (r.effective_to === null || r.effective_to >= date));
}

/** An all-unmet breakdown, for a day with no row yet. */
export function emptyBreakdown(rules: ScoreRule[], date: string): BreakdownItem[] {
  return rulesOn(rules, date)
    .map((r) => ({ slot: r.meter_slot, label: r.label, points: Number(r.points), met: false }))
    .sort((a, b) => a.slot - b.slot || a.label.localeCompare(b.label));
}

/** Ten segments: full when all of a slot's points are met, half when half are. */
export function segments(breakdown: BreakdownItem[]): Segment[] {
  const out: Segment[] = [];
  for (let slot = 1; slot <= METER_SLOTS; slot++) {
    const items = breakdown.filter((b) => b.slot === slot);
    const total = items.reduce((s, b) => s + Number(b.points), 0);
    const met = items.filter((b) => b.met).reduce((s, b) => s + Number(b.points), 0);
    if (total > 0 && met >= total) out.push('full');
    else if (total > 0 && met * 2 >= total) out.push('half');
    else out.push('empty');
  }
  return out;
}

/** The `open:` line: unmet rule labels, or 'Full day.' */
export function openLine(breakdown: BreakdownItem[]): string {
  const open = breakdown.filter((b) => !b.met).map((b) => b.label);
  if (breakdown.length > 0 && open.length === 0) return 'Full day.';
  return `open: ${open.join(' · ')}`;
}

/** '7.5', '7', '10' — a decimal only when needed. Formats the server's number; never computes one. */
export function formatScore(score: number | string | null | undefined): string {
  const n = Number(score ?? 0);
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

/** '½', '1', '1½' for a rule's points on a chip. */
export function formatPoints(points: number): string {
  const n = Number(points);
  const whole = Math.floor(n);
  const half = n - whole >= 0.5;
  if (whole === 0) return half ? '½' : '0';
  return `${whole}${half ? '½' : ''}`;
}

/** The breakdown to show for a day: the server's, or an empty one from the rules. */
export function breakdownFor(row: DayRow | null, rules: ScoreRule[], date: string): BreakdownItem[] {
  return row ? row.score_breakdown : emptyBreakdown(rules, date);
}

/** Points shown on a check chip (or a multi option) that a rule in force scores, if any. */
export function pointsFor(rules: ScoreRule[], date: string, key: string, option?: string): number | null {
  for (const r of rulesOn(rules, date)) {
    if (!r.habit_keys.includes(key)) continue;
    if (option === undefined && r.kind === 'any_true') return Number(r.points);
    if (option !== undefined && r.kind === 'option_selected' && r.option_value === option) return Number(r.points);
  }
  return null;
}
