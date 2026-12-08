// One control per input type. Each calls onSave with the value to store;
// a clearing value (null, false, '', []) removes it.
import { Check, Minus, Plus } from 'lucide-react';
import { useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import type { Habit, Json } from '../types';
import { isTimeString } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { labelWithUnit, ratingOptions } from '../lib/theme';
import { useDebouncedCommit } from '../lib/useDebouncedCommit';

export interface InputProps {
  habit: Habit;
  value: Json | undefined;
  onSave: (v: Json) => void;
}

const isBad = (h: Habit) => h.polarity === 'bad';

// ---- check ----------------------------------------------------------------

export function CheckChip({ habit, value, onSave }: InputProps) {
  const on = value === true;
  return (
    <button
      type="button"
      className={`chip press ${isBad(habit) ? 'bad' : ''}`}
      aria-pressed={on}
      onClick={() => {
        haptic();
        onSave(on ? null : true);
      }}
    >
      <span className="chip-tick" aria-hidden="true">
        <Check size={15} strokeWidth={3} />
      </span>
      {habit.label}
    </button>
  );
}

// ---- time -----------------------------------------------------------------

/**
 * Shows the suggested time, dimmed and unsaved. Tapping opens the native picker
 * at that time; closing it saves whatever it shows, changed or not, and the time
 * turns green. Untouched, nothing is saved (CLAUDE.md rule 5).
 */
export function TimeTile({ habit, value, onSave, suggestion }: InputProps & { suggestion: string | null }) {
  const saved = isTimeString(value) ? value : null;
  const [draft, setDraft] = useState<string | null>(null);
  // Set by a tap or click (not by tabbing past), so that closing the picker on the
  // suggestion counts as choosing it.
  const armed = useRef(false);
  const changed = useRef(false);

  const commit = (v: string) => {
    setDraft(null);
    if (isTimeString(v)) {
      if (v !== saved) onSave(v);
    } else if (v === '' && saved) {
      onSave(null);
    }
  };
  const { schedule, cancel } = useDebouncedCommit<string>(commit, 1000);

  const shown = draft ?? saved ?? suggestion ?? '';
  const filled = draft !== null ? draft !== '' : saved !== null;
  const state = filled ? shown : suggestion ? `suggested ${suggestion}, not saved` : 'not set';

  return (
    <div className={`tile time-tile ${filled ? 'filled' : ''}`}>
      <span className="tile-label">{habit.label}</span>
      <span className="tile-value mono">{shown || '--:--'}</span>
      <input
        type="time"
        className="tile-overlay"
        aria-label={`${habit.label}: ${state}`}
        value={shown}
        onPointerDown={() => {
          armed.current = true;
        }}
        onClick={(e) => {
          armed.current = true;
          try {
            e.currentTarget.showPicker?.();
          } catch {
            /* The native control still opens on tap. */
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') armed.current = true;
        }}
        onChange={(e) => {
          changed.current = true;
          setDraft(e.target.value);
          schedule(e.target.value);
        }}
        onBlur={(e) => {
          cancel();
          const take = armed.current || changed.current;
          armed.current = false;
          changed.current = false;
          if (take) commit(e.currentTarget.value);
          else setDraft(null);
        }}
      />
    </div>
  );
}

// ---- number ---------------------------------------------------------------

function wholeUnits(h: Habit): boolean {
  return h.step !== null && Number.isInteger(h.step) && (h.min_value === null || Number.isInteger(h.min_value));
}

/** Parse what was typed: '' clears, '78,4' is 78.4, anything else non-numeric is an error. */
export function parseNumber(text: string): { ok: true; value: number | null } | { ok: false } {
  const t = text.trim().replace(',', '.');
  if (t === '') return { ok: true, value: null };
  if (!/^-?\d*\.?\d+$|^-?\d+\.$/.test(t)) return { ok: false };
  const n = Number(t);
  return Number.isFinite(n) ? { ok: true, value: n } : { ok: false };
}

export function NumberTile({ habit, value, onSave, placeholder }: InputProps & { placeholder: number | null }) {
  const id = useId();
  const saved = typeof value === 'number' ? String(value) : '';
  const [draft, setDraft] = useState<string | null>(null);
  const [bad, setBad] = useState(false);
  const commit = (text: string) => {
    const p = parseNumber(text);
    if (!p.ok) {
      setBad(true);
      return;
    }
    setBad(false);
    setDraft(null);
    if (p.value !== (typeof value === 'number' ? value : null)) onSave(p.value);
  };
  const { schedule, flush } = useDebouncedCommit<string>(commit, 800);
  return (
    <label className={`tile ${saved ? 'filled' : ''} ${isBad(habit) ? 'bad' : ''}`} htmlFor={id}>
      <span className="tile-label">{labelWithUnit(habit)}</span>
      <input
        id={id}
        className="tile-input mono"
        type="text"
        inputMode={wholeUnits(habit) ? 'numeric' : 'decimal'}
        enterKeyHint="done"
        autoComplete="off"
        placeholder={placeholder !== null ? String(placeholder) : '–'}
        value={draft ?? saved}
        aria-invalid={bad}
        onChange={(e) => {
          setDraft(e.target.value);
          schedule(e.target.value);
        }}
        onBlur={() => flush()}
        onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
          if (e.key === 'Enter') {
            flush();
            e.currentTarget.blur();
          }
        }}
      />
      {bad && <span className="tile-error">Type a number</span>}
    </label>
  );
}

// ---- stepper --------------------------------------------------------------

function decimals(n: number): number {
  const s = String(n);
  const i = s.indexOf('.');
  return i < 0 ? 0 : s.length - i - 1;
}

/** One step up or down, rounded to the step's precision. From empty, + gives one step; − at the minimum clears. */
export function stepValue(current: number | null, h: Habit, dir: 1 | -1): number | null {
  const step = h.step && h.step > 0 ? h.step : 1;
  const min = h.min_value ?? 0;
  const max = h.max_value ?? Infinity;
  if (current === null) return dir === 1 ? Math.min(max, Math.max(min, step)) : null;
  if (dir === -1 && current <= min) return null;
  const places = Math.max(decimals(step), decimals(current));
  const next = Number((current + dir * step).toFixed(places));
  return Math.min(max, Math.max(min, next));
}

export function StepperTile({ habit, value, onSave }: InputProps) {
  const id = useId();
  const saved = typeof value === 'number' ? value : null;
  const [draft, setDraft] = useState<{ v: number | null } | null>(null);
  const { schedule } = useDebouncedCommit<number | null>((v) => {
    setDraft(null);
    onSave(v);
  }, 400);
  const current = draft ? draft.v : saved;
  const tap = (dir: 1 | -1) => {
    haptic();
    const next = stepValue(current, habit, dir);
    setDraft({ v: next });
    schedule(next);
  };
  return (
    <div className={`tile ${current !== null ? 'filled' : ''} ${isBad(habit) ? 'bad' : ''}`} role="group" aria-labelledby={id}>
      <span className="tile-label" id={id}>
        {labelWithUnit(habit)}
      </span>
      <span className="stepper">
        <button type="button" className="step-btn press" aria-label={`Less ${habit.label}`} onClick={() => tap(-1)} disabled={current === null}>
          <Minus size={18} strokeWidth={2.5} />
        </button>
        <span className="step-val mono" aria-live="polite">
          {current === null ? '–' : current}
        </span>
        <button
          type="button"
          className="step-btn press"
          aria-label={`More ${habit.label}`}
          onClick={() => tap(1)}
          disabled={current !== null && habit.max_value !== null && current >= habit.max_value}
        >
          <Plus size={18} strokeWidth={2.5} />
        </button>
      </span>
    </div>
  );
}

// ---- rating ---------------------------------------------------------------

export function RatingRow({ habit, value, onSave }: InputProps) {
  const id = useId();
  const options = ratingOptions(habit);
  const picked = options.find((o) => o.value === value);
  return (
    <div className="rate-row">
      <span className="rate-label">
        <span className="name" id={id}>
          {habit.label}
        </span>
        <span className="word" style={picked ? { color: picked.colour } : undefined}>
          {picked ? picked.word : 'Tap to rate'}
        </span>
      </span>
      <span className="faces" role="group" aria-labelledby={id}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            className="face press"
            style={{ '--c': o.colour } as CSSProperties}
            aria-pressed={value === o.value}
            aria-label={`${habit.label} ${o.value}: ${o.word}`}
            onClick={() => {
              haptic();
              onSave(value === o.value ? null : o.value);
            }}
          >
            {o.face ? <span className="emo">{o.face}</span> : <span className="mono">{o.value}</span>}
          </button>
        ))}
      </span>
    </div>
  );
}

// ---- select ---------------------------------------------------------------

export function SelectRow({ habit, value, onSave }: InputProps) {
  const id = useId();
  return (
    <div className="select-row">
      <span className="name" id={id}>
        {habit.label}
      </span>
      <span className="segmented" role="group" aria-labelledby={id}>
        {(habit.options ?? []).map((o) => (
          <button
            key={o}
            type="button"
            className="press"
            aria-pressed={value === o}
            onClick={() => {
              haptic();
              onSave(value === o ? null : o);
            }}
          >
            {o}
          </button>
        ))}
      </span>
    </div>
  );
}

// ---- multi ----------------------------------------------------------------

export function MultiInput({ habit, value, onSave }: InputProps) {
  const id = useId();
  const picked = Array.isArray(value) ? (value as string[]) : [];
  const toggle = (o: string) => {
    haptic();
    const next = picked.includes(o) ? picked.filter((x) => x !== o) : [...picked, o];
    const order = habit.options ?? [];
    next.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    onSave(next.length ? next : null);
  };
  return (
    <div className="field-block">
      <span className="caption" id={id}>
        {habit.label}
      </span>
      <span className="chips" role="group" aria-labelledby={id}>
        {(habit.options ?? []).map((o) => (
          <button
            key={o}
            type="button"
            className={`chip chip-sm press ${isBad(habit) ? 'bad' : ''}`}
            aria-pressed={picked.includes(o)}
            onClick={() => toggle(o)}
          >
            {o}
          </button>
        ))}
      </span>
    </div>
  );
}

// ---- text -----------------------------------------------------------------

/** One line, saved 1 s after typing stops and on leaving the field. A note sits under its meal with no caption. */
export function TextInput({ habit, value, onSave, note = false }: InputProps & { note?: boolean }) {
  const id = useId();
  const saved = typeof value === 'string' ? value : '';
  const [draft, setDraft] = useState<string | null>(null);
  const { schedule, flush } = useDebouncedCommit<string>((v) => {
    setDraft(null);
    if (v.trim() !== saved.trim()) onSave(v.trim() === '' ? null : v);
  }, 1000);
  const input = (
    <input
      id={id}
      className={`text-input ${saved ? 'filled' : ''} ${note ? 'note-input' : ''}`}
      type="text"
      maxLength={500}
      enterKeyHint="done"
      autoComplete="off"
      aria-label={note ? habit.label : undefined}
      placeholder={note ? `${habit.label} (optional)` : 'Tip: tap 🎤 on the keyboard to dictate'}
      value={draft ?? saved}
      onChange={(e) => {
        setDraft(e.target.value);
        schedule(e.target.value);
      }}
      onBlur={() => flush()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
  if (note) return input;
  return (
    <div className="field-block">
      <label className="caption" htmlFor={id}>
        {habit.label}
      </label>
      {input}
    </div>
  );
}
