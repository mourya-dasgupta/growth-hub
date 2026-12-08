// Colours and icons. Presentation only: nothing here decides a score (CLAUDE.md rule 3).
import { BookOpen, Dumbbell, Moon, Music, Salad, Sparkles, Sunrise, Zap, type LucideIcon } from 'lucide-react';
import type { DayType, Habit } from '../types';

export interface SectionTheme {
  hue: string;
  hue2: string;
  icon: LucideIcon;
}

const MORNING: SectionTheme = { hue: '#ffb547', hue2: '#ff8552', icon: Sunrise };
const TRAINING: SectionTheme = { hue: '#ff6f91', hue2: '#ff9d5c', icon: Dumbbell };
const NUTRITION: SectionTheme = { hue: '#5ee38f', hue2: '#b5ec5b', icon: Salad };
const PRODUCTIVITY: SectionTheme = { hue: '#a98bff', hue2: '#6fa8ff', icon: Zap };
const EVENING: SectionTheme = { hue: '#7f9cff', hue2: '#c48bff', icon: Moon };

const KNOWN: Record<string, SectionTheme> = {
  morning: MORNING,
  training: TRAINING,
  nutrition: NUTRITION,
  food: NUTRITION,
  productivity: PRODUCTIVITY,
  'work & learning': PRODUCTIVITY,
  evening: EVENING,
  practice: { hue: '#2dd4bf', hue2: '#38bdf8', icon: Music },
  learning: { hue: '#38bdf8', hue2: '#818cf8', icon: BookOpen },
};

/** Sections the owner adds get a steady colour from this list. */
const PALETTE: SectionTheme[] = [
  { hue: '#2dd4bf', hue2: '#38bdf8', icon: Sparkles },
  { hue: '#f472b6', hue2: '#c084fc', icon: Sparkles },
  { hue: '#facc15', hue2: '#fb923c', icon: Sparkles },
  { hue: '#38bdf8', hue2: '#818cf8', icon: Sparkles },
];

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

export function sectionTheme(name: string): SectionTheme {
  const k = name.trim().toLowerCase();
  return KNOWN[k] ?? PALETTE[hash(k) % PALETTE.length]!;
}

export const DAY_TYPE_COLOURS: Record<DayType, string> = {
  WFH: '#60a5fa',
  Weekend: '#c084fc',
  'Field Day': '#fbbf24',
  Sick: '#fb7185',
  Vacation: '#2dd4bf',
};

/** The meter's ten segments run from cyan through green to lime. */
export const SEGMENT_COLOURS = [
  '#22d3ee',
  '#22d8d0',
  '#26dcb4',
  '#2ddc9e',
  '#34d995',
  '#4fdc85',
  '#6be177',
  '#84e468',
  '#97e65c',
  '#a3e635',
];

const SCALE_COLOURS = ['#f87171', '#fb923c', '#facc15', '#a3e635', '#34d399'];

export interface RatingOption {
  value: number;
  face: string | null;
  word: string;
  colour: string;
}

/**
 * The options a rating shows. 1–5 ratings use the five-face scale mood apps use;
 * a bad-polarity rating (stress) runs from calm to stressed and from green to red.
 */
export function ratingOptions(h: Habit): RatingOption[] {
  const min = h.min_value ?? 1;
  const max = h.max_value ?? 5;
  const bad = h.polarity === 'bad';
  if (min === 1 && max === 5) {
    const faces = bad ? ['😌', '🙂', '😐', '😟', '😫'] : ['😣', '🙁', '😐', '🙂', '😄'];
    const words = bad ? ['Very low', 'Low', 'Medium', 'High', 'Very high'] : ['Awful', 'Bad', 'Okay', 'Good', 'Great'];
    const colours = bad ? [...SCALE_COLOURS].reverse() : SCALE_COLOURS;
    return [1, 2, 3, 4, 5].map((v, i) => ({ value: v, face: faces[i]!, word: words[i]!, colour: colours[i]! }));
  }
  const out: RatingOption[] = [];
  const n = Math.min(11, max - min + 1);
  for (let i = 0; i < n; i++) {
    const pos = n === 1 ? 1 : i / (n - 1);
    const idx = Math.round((bad ? 1 - pos : pos) * (SCALE_COLOURS.length - 1));
    out.push({ value: min + i, face: null, word: String(min + i), colour: SCALE_COLOURS[idx]! });
  }
  return out;
}

/** History's score pill colour. It colours the server's score; it never computes one. */
export function scoreBand(score: number): 'high' | 'mid' | 'low' {
  if (score >= 7) return 'high';
  if (score >= 4) return 'mid';
  return 'low';
}

/** 'Weight (kg)', 'FDE (hrs)'; no brackets when the label already says it ('Steps'). */
export function labelWithUnit(h: Pick<Habit, 'label' | 'unit'>): string {
  const unit = h.unit?.trim();
  if (!unit || h.label.toLowerCase().includes(unit.toLowerCase())) return h.label;
  return `${h.label} (${unit})`;
}
