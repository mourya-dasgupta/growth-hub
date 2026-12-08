import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { DAY_TYPES, type DayRow, type DayType, type Habit, type Json, type ScoreRule } from '../types';
import { addDays, isDateString, relativeTag, shortDate, weekday } from '../lib/dates';
import { defaultDayType, todayLayout, type Section } from '../lib/habits';
import { breakdownFor, pointsFor } from '../lib/meter';
import { getStore, useApp } from '../lib/store';
import { lastNumber, suggestTime } from '../lib/suggest';
import { Meter } from '../components/Meter';
import { SyncChip } from '../components/SyncChip';
import {
  CheckChip,
  MultiInput,
  NumberInput,
  RatingInput,
  SelectInput,
  StepperInput,
  TextInput,
  TimeInput,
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
    rel === 'today' ? 'rel-today' : rel === 'tomorrow' ? 'rel-tomorrow' : rel === 'yesterday' && !logged ? 'rel-yesterday-open' : '';
  const relText = rel === 'other' ? (logged ? 'LOGGED' : date < today ? 'NOT LOGGED' : '') : rel.toUpperCase();

  const autoType = view.dayType === null;
  const shownType = view.dayType ?? defaultDayType(date);
  const breakdown = breakdownFor(view.row, s.rules, date);
  const layout = todayLayout(s.habits, view.data);
  const [moreOpen, setMoreOpen] = useState(false);

  const save = (key: string) => (v: Json) => store.setEntry(date, key, v);

  return (
    <>
      <header className="day-head">
        <div className="day-row">
          <h1 className="weekday">{weekday(date)}</h1>
          <div className="date-nav">
            <button type="button" className="arrow" aria-label="Previous day" onClick={() => onDate(addDays(date, -1))}>
              ◀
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
              className="arrow"
              aria-label="Next day"
              disabled={date >= tomorrow}
              onClick={() => onDate(addDays(date, 1))}
            >
              ▶
            </button>
          </div>
        </div>
        <div className="day-row">
          <span className={`rel ${relClass}`}>{relText ? `● ${relText}` : ' '}</span>
          <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {extraChip}
            <SyncChip />
          </span>
        </div>
        <div className="daytype" role="group" aria-label="Day type">
          {DAY_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={shownType === t}
              aria-label={autoType && shownType === t ? `${t} (automatic, not saved yet)` : t}
              className={autoType && shownType === t ? 'auto' : ''}
              onClick={() => store.setDayType(date, t)}
            >
              {SHORT[t]}
            </button>
          ))}
        </div>
        {autoType && (
          <p className="auto-note">
            {shownType} is automatic: it is saved with the day’s first entry, or tap to choose.
          </p>
        )}
        <Meter breakdown={breakdown} score={view.row?.score ?? 0} pending={view.pending} />
      </header>

      <div key={date}>
        {layout.daily.map((sec) => (
          <SectionView key={sec.name} section={sec} data={view.data} rules={s.rules} rows={rows} date={date} save={save} />
        ))}
        {layout.moreCount > 0 && (
          <>
            <button type="button" className="more-toggle" aria-expanded={moreOpen} onClick={() => setMoreOpen(!moreOpen)}>
              {moreOpen ? '▾' : '▸'} More ({layout.moreCount})
            </button>
            {moreOpen && (
              <div className="more-body">
                {layout.more.map((sec) => (
                  <SectionView
                    key={sec.name}
                    section={sec}
                    data={view.data}
                    rules={s.rules}
                    rows={rows}
                    date={date}
                    save={save}
                  />
                ))}
              </div>
            )}
          </>
        )}
        {s.habits.length === 0 && <p className="note" style={{ padding: '24px 0' }}>Loading your habits…</p>}
      </div>
    </>
  );
}

function SectionView({
  section,
  data,
  rules,
  rows,
  date,
  save,
}: {
  section: Section;
  data: Record<string, Json>;
  rules: ScoreRule[];
  rows: DayRow[];
  date: string;
  save: (key: string) => (v: Json) => void;
}) {
  // Consecutive check habits share one wrapping row of chips.
  const blocks: (Habit | Habit[])[] = [];
  for (const h of section.habits) {
    const last = blocks[blocks.length - 1];
    if (h.input_type === 'check') {
      if (Array.isArray(last)) last.push(h);
      else blocks.push([h]);
    } else blocks.push(h);
  }
  return (
    <section className="section" aria-label={section.name}>
      <h2>{section.name}</h2>
      {blocks.map((b) =>
        Array.isArray(b) ? (
          <div className="chips" key={b[0]?.key}>
            {b.map((h) => (
              <CheckChip key={h.key} habit={h} value={data[h.key]} onSave={save(h.key)} points={pointsFor(rules, date, h.key)} />
            ))}
          </div>
        ) : (
          <HabitRow key={b.key} habit={b} value={data[b.key]} rules={rules} rows={rows} date={date} onSave={save(b.key)} />
        ),
      )}
    </section>
  );
}

function HabitRow({
  habit,
  value,
  rules,
  rows,
  date,
  onSave,
}: {
  habit: Habit;
  value: Json | undefined;
  rules: ScoreRule[];
  rows: DayRow[];
  date: string;
  onSave: (v: Json) => void;
}) {
  const p = { habit, value, onSave };
  switch (habit.input_type) {
    case 'time':
      return <TimeInput {...p} suggestion={suggestTime(habit.key, rows, date)} />;
    case 'number':
      return <NumberInput {...p} placeholder={lastNumber(habit.key, rows, date)} />;
    case 'stepper':
      return <StepperInput {...p} />;
    case 'rating':
      return <RatingInput {...p} />;
    case 'select':
      return <SelectInput {...p} />;
    case 'multi':
      return <MultiInput {...p} pointsFor={(o) => pointsFor(rules, date, habit.key, o)} />;
    case 'text':
      return <TextInput {...p} />;
    case 'check':
      return <CheckChip {...p} points={pointsFor(rules, date, habit.key)} />;
  }
}
