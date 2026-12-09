// Shapes of the rows the app reads. They mirror supabase/migrations/0001_core.sql.

export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

export type InputType = 'check' | 'number' | 'stepper' | 'rating' | 'select' | 'multi' | 'text' | 'time';
export type Polarity = 'good' | 'bad' | 'neutral';
export type Placement = 'daily' | 'more';

export const DAY_TYPES = ['WFH', 'Weekend', 'Field Day', 'Sick', 'Vacation'] as const;
export type DayType = (typeof DAY_TYPES)[number];

export interface Habit {
  id: string;
  key: string;
  label: string;
  section: string;
  input_type: InputType;
  options: string[] | null;
  unit: string | null;
  step: number | null;
  min_value: number | null;
  max_value: number | null;
  show_when: string[] | null;
  polarity: Polarity;
  placement: Placement;
  sort_order: number;
  archived: boolean;
}

export interface ScoreRule {
  id: string;
  meter_slot: number;
  label: string;
  points: number;
  kind: 'any_true' | 'sum_gte' | 'time_lte' | 'bedtime_lte' | 'text_present' | 'option_selected';
  habit_keys: string[];
  threshold: number | null;
  at_or_before: string | null;
  option_value: string | null;
  effective_from: string;
  effective_to: string | null;
}

export interface BreakdownItem {
  slot: number;
  label: string;
  points: number;
  met: boolean;
}

/** One row of day_logs, exactly as the server returned it. */
export interface DayRow {
  log_date: string;
  day_type: DayType | null;
  data: Record<string, Json>;
  score: number;
  score_breakdown: BreakdownItem[];
  updated_at?: string;
}

/** What the screen shows for a day: the server row with queued edits on top. */
export interface DayView {
  date: string;
  row: DayRow | null;
  dayType: DayType | null;
  data: Record<string, Json>;
  /** True while edits for this day are still waiting to reach the server. */
  pending: boolean;
}
