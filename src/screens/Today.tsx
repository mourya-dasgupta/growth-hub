import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useId, useMemo, type CSSProperties, type ReactNode } from 'react';
import { DAY_TYPES, type DayRow, type DayType, type Habit, type Json } from '../types';
import { addDays, isDateString, relativeTag, shortDate, weekday } from '../lib/dates';
import { haptic } from '../lib/haptics';
import { blocks, defaultDayType, filledCount, todayLayout, type Section } from '../lib/habits';
import { breakdownFor } from '../lib/meter';
import { getStore, useApp } from '../lib/store';
import { lastNumber, suggestTime } from '../lib/suggest';
import { DAY_TYPE_COLOURS, sectionTheme } from '../lib/theme';
import { ScoreCard } from '../components/Meter';
import { SyncChip } from '../components/SyncChip';
import {
  CheckChip,
  MultiInput,
  NumberTile,
  RatingRow,
  SelectRow,
  StepperTile,
  TextInput,
  TimeTile,
} from '../components/HabitInputs';

const SHORT: Record<DayType, string> = { WFH: 'WFH', Weekend: 'Weekend', 'Field Day': 'Field', Sick: 'Sick', Vacation: 'Vac' };

export function Today({
  date,
  today,
  onDate,
  extraChip,
}: {
  date: string;
  today: string;
  onDate: (d: string) => void;
  extraChip?: ReactNode;
}) {
  const s = useApp();
  const store = getStore();
  const view = store.view(date);
  const tomorrow = addDays(today, 1);

  useEffect(() => {
    void store.ensureDay(date);
  }, [store, date]);

  const rows = useMemo(() => Object.values(s.days), [s.days]);
  const rel = relativeTag(date, today);
  const logged = view.row !== null || view.pending;
  const relClass =
    rel === 'today' ? 'rel-today' : rel === 'tomorrow' ? 'rel-tomorrow' : rel === 'yesterday' && !logged ? 'rel-open' : '';
  const relText = rel === 'other' ? (logged ? 'LOGGED' : date < today ? 'NOT LOGGED' : '') : rel.toUpperCase();

  const autoType = view.dayType === null;
  const shownType = view.dayType ?? defaultDayType(date);
  const breakdown = breakdownFor(view.row, s.rules, date);
  const sections = todayLayout(s.habits, view.data);
  const save = (key: string) => (v: Json) => store.setEntry(date, key, v);

  return (
    <>
      <header className="top">
        <div className="title-row">
          <h1 className="weekday">{weekday(date)}</h1>
          <div className="date-nav">
            <button type="button" className="nav-btn press" aria-label="Previous day" onClick={() => onDate(addDays(date, -1))}>
              <ChevronLeft size={20} strokeWidth={2.4} />
            </button>
            <label className="date-pick mono">
              {shortDate(date, today)}
              <input
                type="date"
                aria-label="Pick a date"
                value={date}
                max={tomorrow}
                onClick={(e) => {
                  try {
                    e.currentTarget.showPicker?.();
                  } catch {
                    /* fine: the native control opens on tap */
                  }
                }}
                onChange={(e) => {
                  const d = e.target.value;
                  if (isDateString(d) && d <= tomorrow) onDate(d);
                }}
              />
            </label>
            <button
              type="button"
              className="nav-btn press"
              aria-label="Next day"
              disabled={date >= tomorrow}
              onClick={() => onDate(addDays(date, 1))}
            >
              <ChevronRight size={20} strokeWidth={2.4} />
            </button>
          </div>
        </div>
        <div className="status-row">
          {relText ? <span className={`rel ${relClass}`}>{relText}</span> : <span />}
          <span className="status-chips">
            {extraChip}
            <SyncChip />
          </span>
        </div>
        <div className="daytypes" role="group" aria-label="Day type">
          {DAY_TYPES.map((t) => {
            const on = shownType === t;
            return (
              <button
                key={t}
                type="button"
                className={`dt press ${on && autoType ? 'auto' : ''}`}
                style={{ '--dt': DAY_TYPE_COLOURS[t] } as CSSProperties}
                aria-pressed={on}
                aria-label={on && autoType ? `${t} (automatic, not saved yet)` : t}
                onClick={() => {
                  haptic();
                  store.setDayType(date, t);
                }}
              >
                {SHORT[t]}
                {on && autoType && <span className="auto-tag">auto</span>}
              </button>
            );
          })}
        </div>
        <ScoreCard breakdown={breakdown} score={view.row?.score ?? 0} pending={view.pending} />
      </header>

      <div className="cards" key={date}>
        {sections.map((sec) => (
          <SectionCard key={sec.name} section={sec} data={view.data} rows={rows} date={date} save={save} />
        ))}
        {s.habits.length === 0 && <p className="note loading-note">Loading your habits…</p>}
      </div>
    </>
  );
}

function SectionCard({
  section,
  data,
  rows,
  date,
  save,
}: {
  section: Section;
  data: Record<string, Json>;
  rows: DayRow[];
  date: string;
  save: (key: string) => (v: Json) => void;
}) {
  const id = useId();
  const theme = sectionTheme(section.name);
  const Icon = theme.icon;
  // Meal notes are optional extras, so they don't count towards the card's tally.
  const countable = section.habits.filter((h) => !(h.input_type === 'text' && h.show_when?.length));
  const filled = filledCount(countable, data);
  const done = countable.length > 0 && filled === countable.length;
  return (
    <section className="card" style={{ '--hue': theme.hue, '--hue-2': theme.hue2 } as CSSProperties} aria-labelledby={id}>
      <header className="card-head">
        <span className="card-icon" aria-hidden="true">
          <Icon size={17} strokeWidth={2.4} />
        </span>
        <h2 id={id}>{section.name}</h2>
        <span className={`card-count mono ${done ? 'done' : ''}`} aria-label={`${filled} of ${countable.length} filled`}>
          {filled}/{countable.length}
        </span>
      </header>
      <div className="card-body">
        {blocks(section.habits).map((b) => {
          if (b.kind === 'chips') {
            return (
              <div className="chips" key={b.habits[0]!.key}>
                {b.habits.map((h) => (
                  <CheckChip key={h.key} habit={h} value={data[h.key]} onSave={save(h.key)} />
                ))}
              </div>
            );
          }
          if (b.kind === 'tiles') {
            return (
              <div className="tiles" key={b.habits[0]!.key} style={{ '--cols': b.cols } as CSSProperties}>
                {b.habits.map((h) => (
                  <Tile key={h.key} habit={h} value={data[h.key]} rows={rows} date={date} onSave={save(h.key)} />
                ))}
              </div>
            );
          }
          return <Row key={b.habit.key} habit={b.habit} value={data[b.habit.key]} onSave={save(b.habit.key)} />;
        })}
      </div>
    </section>
  );
}

function Tile({
  habit,
  value,
  rows,
  date,
  onSave,
}: {
  habit: Habit;
  value: Json | undefined;
  rows: DayRow[];
  date: string;
  onSave: (v: Json) => void;
}) {
  const p = { habit, value, onSave };
  if (habit.input_type === 'time') return <TimeTile {...p} suggestion={suggestTime(habit.key, rows, date)} />;
  if (habit.input_type === 'stepper') return <StepperTile {...p} />;
  return <NumberTile {...p} placeholder={lastNumber(habit.key, rows, date)} />;
}

function Row({ habit, value, onSave }: { habit: Habit; value: Json | undefined; onSave: (v: Json) => void }) {
  const p = { habit, value, onSave };
  switch (habit.input_type) {
    case 'rating':
      return <RatingRow {...p} />;
    case 'select':
      return <SelectRow {...p} />;
    case 'multi':
      return <MultiInput {...p} />;
    case 'text':
      return <TextInput {...p} note={!!habit.show_when?.length} />;
    default:
      return <CheckChip {...p} />;
  }
}
