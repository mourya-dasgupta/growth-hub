// Plain-language descriptions of the scoring rules, for Settings → Scoring.
// Presentation only: whether a rule is met is decided by Postgres (CLAUDE.md rule 3).
import type { Habit, ScoreRule } from '../types';

function names(rule: ScoreRule, habits: Habit[]): string[] {
  return rule.habit_keys.map((key) => {
    const h = habits.find((x) => x.key === key);
    if (!h) return key;
    return h.archived ? `${h.label} (archived)` : h.label;
  });
}

/** 'Gym', 'Gym or Run', 'Gym, Run or Football' */
function either(items: string[], word = 'or'): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} ${word} ${items[items.length - 1]}`;
}

function clock(t: string | null): string {
  return (t ?? '').slice(0, 5);
}

/** What has to happen for a rule to be met, in the owner's current habit names. */
export function describeRule(rule: ScoreRule, habits: Habit[]): string {
  const n = names(rule, habits);
  switch (rule.kind) {
    case 'any_true':
      return `${either(n)} ticked`;
    case 'time_lte':
      return `${either(n)} ${clock(rule.at_or_before)} or earlier`;
    case 'bedtime_lte':
      return `${either(n)} ${clock(rule.at_or_before)} or earlier (after midnight counts as late)`;
    case 'text_present':
      return `${either(n)} written`;
    case 'option_selected':
      return `“${rule.option_value}” chosen in ${either(n)}`;
    case 'sum_gte': {
      const unit = rule.habit_keys.map((k) => habits.find((h) => h.key === k)?.unit).find(Boolean) ?? '';
      return `${n.join(' + ')} add up to ${rule.threshold}${unit ? ` ${unit}` : ''} or more`;
    }
    default:
      return n.join(', ');
  }
}

/** Habits on Today that no rule in force looks at. */
export function unscoredHabits(habits: Habit[], rules: ScoreRule[]): Habit[] {
  const scored = new Set(rules.flatMap((r) => r.habit_keys));
  return habits.filter((h) => !h.archived && !scored.has(h.key)).sort((a, b) => a.sort_order - b.sort_order);
}
