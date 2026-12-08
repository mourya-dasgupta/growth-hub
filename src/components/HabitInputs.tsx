// One control per input type (SPEC 5.2). Each calls onSave with the value to store;
// a clearing value (null, false, '', []) removes it.
import { useState, type KeyboardEvent } from 'react';
import type { Habit, Json } from '../types';
import { isTimeString } from '../lib/dates';
import { formatPoints } from '../lib/meter';
import { useDebouncedCommit } from '../lib/useDebouncedCommit';

export interface InputProps {
  habit: Habit;
  value: Json | undefined;
  onSave: (v: Json) => void;
}

const tone = (h: Habit) => h.polarity;

// ---- check ----------------------------------------------------------------

export function CheckChip({ habit, value, onSave, points }: InputProps & { points: number | null }) {
  const on = value === true;
  return (
    <button
      type="button"
      className={`chip ${tone(habit)}`}
      aria-pressed={on}
      onClick={() => onSave(on ? null : true)}
    >
      {habit.label}
      {points !== null && (
        <span className="pts" aria-label={`${points} point${points === 1 ? '' : 's'}`}>
          {formatPoints(points)}
        </span>
      )}
    </button>
  );
}

// ---- time -----------------------------------------------------------------

export function TimeInput({ habit, value, onSave, suggestion }: InputProps & { suggestion: string | null }) {
  const saved = isTimeString(value) ? value : null;
  const [draft, setDraft] = useState<string | null>(null);
  const { schedule, flush, cancel } = useDebouncedCommit<string>((v) => {
    setDraft(null);
    if (isTimeString(v)) onSave(v);
    else if (v === '') onSave(null);
  }, 1000);

  const shown = draft ?? saved ?? '';
  const picker = (
    <input
      type="time"
      aria-label={`${habit.label}: choose a time`}
      value={shown}
      onClick={(e) => {
        try {
          e.currentTarget.showPicker?.();
        } catch {
          /* Not supported: the native control still works. */
        }
      }}
      onChange={(e) => {
        setDraft(e.target.value);
        schedule(e.target.value);
      }}
      onBlur={() => flush()}
    />
  );

  return (
    <div className="row">
      <span className="row-label">{habit.label}</span>
      <span className="row-control">
        {saved || draft ? (
          <>
            <span className="overlay-wrap">
              <span className="chip time-value good">{shown || '--:--'}</span>
              {picker}
            </span>
            <button
              type="button"
              className="clear-btn"
              aria-label={`Clear ${habit.label}`}
              onClick={() => {
                cancel();
                setDraft(null);
                onSave(null);
              }}
            >
              ×
            </button>
          </>
        ) : (
          <>
            {suggestion && (
              <button
                type="button"
                className="chip suggest"
                aria-label={`Save ${habit.label} as ${suggestion}`}
                onClick={() => onSave(suggestion)}
              >
                {suggestion} ✓
              </button>
            )}
            <span className="overlay-wrap">
              <span className="btn-link" aria-hidden="true">
                {suggestion ? 'change' : 'set'}
              </span>
              {picker}
            </span>
          </>
        )}
      </span>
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

export function NumberInput({ habit, value, onSave, placeholder }: InputProps & { placeholder: number | null }) {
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
  const shown = draft ?? saved;
  return (
    <div className="row">
      <label className="row-label" htmlFor={`h-${habit.key}`}>
        {habit.label}
      </label>
      <span className="row-control num">
        <input
          id={`h-${habit.key}`}
          className={`${saved ? 'filled' : ''} ${tone(habit)}`}
          type="text"
          inputMode={wholeUnits(habit) ? 'numeric' : 'decimal'}
          enterKeyHint="done"
          autoComplete="off"
          placeholder={placeholder !== null ? String(placeholder) : ''}
          value={shown}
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
        <span className="unit">{habit.unit ?? ''}</span>
        {bad && <span className="inline-error">Type a number</span>}
      </span>
    </div>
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

export function StepperInput({ habit, value, onSave }: InputProps) {
  const saved = typeof value === 'number' ? value : null;
  const [draft, setDraft] = useState<{ v: number | null } | null>(null);
  const { schedule } = useDebouncedCommit<number | null>((v) => {
    setDraft(null);
    onSave(v);
  }, 400);
  const current = draft ? draft.v : saved;
  const tap = (dir: 1 | -1) => {
    const next = stepValue(current, habit, dir);
    setDraft({ v: next });
    schedule(next);
  };
  return (
    <div className="row">
      <span className="row-label" id={`l-${habit.key}`}>
        {habit.label}
      </span>
      <span className="row-control stepper" role="group" aria-labelledby={`l-${habit.key}`}>
        <button type="button" aria-label={`Less ${habit.label}`} onClick={() => tap(-1)} disabled={current === null}>
          −
        </button>
        <span className={`val ${current !== null ? 'filled' : ''} ${tone(habit)}`} aria-live="polite">
          {current === null ? '–' : current}
          {current !== null && habit.unit ? <span className="unit"> {habit.unit}</span> : null}
        </span>
        <button
          type="button"
          aria-label={`More ${habit.label}`}
          onClick={() => tap(1)}
          disabled={current !== null && habit.max_value !== null && current >= habit.max_value}
        >
          +
        </button>
      </span>
    </div>
  );
}

// ---- rating ---------------------------------------------------------------

export function RatingInput({ habit, value, onSave }: InputProps) {
  const min = habit.min_value ?? 1;
  const max = habit.max_value ?? 5;
  const n: number[] = [];
  for (let i = min; i <= max && n.length < 11; i++) n.push(i);
  return (
    <div className="row">
      <span className="row-label" id={`l-${habit.key}`}>
        {habit.label}
      </span>
      <span className="row-control rating" role="group" aria-labelledby={`l-${habit.key}`}>
        {n.map((i) => (
          <button
            key={i}
            type="button"
            className={tone(habit)}
            aria-pressed={value === i}
            aria-label={`${habit.label} ${i}`}
            onClick={() => onSave(value === i ? null : i)}
          >
            {i}
          </button>
        ))}
      </span>
    </div>
  );
}

// ---- select ---------------------------------------------------------------

export function SelectInput({ habit, value, onSave }: InputProps) {
  return (
    <div className="row-block">
      <span className="row-label" id={`l-${habit.key}`}>
        {habit.label}
      </span>
      <span className="seg-buttons" role="group" aria-labelledby={`l-${habit.key}`}>
        {(habit.options ?? []).map((o) => (
          <button
            key={o}
            type="button"
            className={habit.polarity === 'neutral' ? '' : tone(habit)}
            aria-pressed={value === o}
            onClick={() => onSave(value === o ? null : o)}
          >
            {o}
          </button>
        ))}
      </span>
    </div>
  );
}

// ---- multi ----------------------------------------------------------------

export function MultiInput({
  habit,
  value,
  onSave,
  pointsFor,
}: InputProps & { pointsFor: (option: string) => number | null }) {
  const picked = Array.isArray(value) ? (value as string[]) : [];
  const toggle = (o: string) => {
    const next = picked.includes(o) ? picked.filter((x) => x !== o) : [...picked, o];
    const order = habit.options ?? [];
    next.sort((a, b) => order.indexOf(a) - order.indexOf(b));
    onSave(next.length ? next : null);
  };
  return (
    <div className="row-block">
      <span className="row-label" id={`l-${habit.key}`}>
        {habit.label}
      </span>
      <span className="chips" role="group" aria-labelledby={`l-${habit.key}`} style={{ padding: 0 }}>
        {(habit.options ?? []).map((o) => {
          const pts = pointsFor(o);
          return (
            <button
              key={o}
              type="button"
              className={`chip chip-small ${habit.polarity === 'neutral' ? 'good' : tone(habit)}`}
              aria-pressed={picked.includes(o)}
              onClick={() => toggle(o)}
            >
              {o}
              {pts !== null && <span className="pts">{formatPoints(pts)}</span>}
            </button>
          );
        })}
      </span>
    </div>
  );
}

// ---- text -----------------------------------------------------------------

export function TextInput({ habit, value, onSave }: InputProps) {
  const saved = typeof value === 'string' ? value : '';
  const [draft, setDraft] = useState<string | null>(null);
  const { schedule, flush } = useDebouncedCommit<string>((v) => {
    setDraft(null);
    if (v.trim() !== saved.trim()) onSave(v.trim() === '' ? null : v);
  }, 1000);
  const shown = draft ?? saved;
  return (
    <div className="row-block">
      <label className="row-label" htmlFor={`h-${habit.key}`}>
        {habit.label}
      </label>
      <input
        id={`h-${habit.key}`}
        className={`text-input ${saved ? 'filled' : ''}`}
        type="text"
        maxLength={500}
        enterKeyHint="done"
        autoComplete="off"
        value={shown}
        onChange={(e) => {
          setDraft(e.target.value);
          schedule(e.target.value);
        }}
        onBlur={() => flush()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
      {!saved && draft === null && <p className="hint">Tip: tap the mic on the keyboard to dictate</p>}
    </div>
  );
}
