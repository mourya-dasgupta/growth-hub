import { Archive, ArchiveRestore, ChevronDown, ChevronUp } from 'lucide-react';
import { useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import type { Habit, InputType, Polarity } from '../types';
import { groupSections, reorder } from '../lib/habits';
import { formatPoints, rulesOn } from '../lib/meter';
import { ADDABLE_TYPES, buildHabit, EMPTY_FORM, type HabitForm } from '../lib/newHabit';
import { getStore, useApp } from '../lib/store';
import { sectionTheme } from '../lib/theme';
import { versionLine } from '../lib/version';
import { SyncChip } from '../components/SyncChip';

const TYPE_LABEL: Record<InputType, string> = {
  check: 'Tick',
  number: 'Number',
  stepper: 'Stepper',
  rating: 'Rating',
  select: 'Choice',
  multi: 'Multi-choice',
  text: 'Text',
  time: 'Time',
};

export function Settings({ today, updateChip }: { today: string; updateChip?: ReactNode }) {
  const s = useApp();
  return (
    <>
      <div className="page-head">
        <h1 className="page-title">Settings</h1>
        <SyncChip />
      </div>
      <HabitsEditor habits={s.habits} />
      <AddHabit habits={s.habits} />
      <Scoring today={today} />
      <section className="set-card" aria-labelledby="account-h">
        <h2 id="account-h">Account</h2>
        <p className="note">Signed in as {s.email}</p>
        <div>
          <button
            type="button"
            className="btn"
            onClick={() => {
              const n = s.sync.queue.length;
              if (
                n > 0 &&
                !window.confirm(`${n} edit${n === 1 ? ' has' : 's have'} not synced yet and will be lost. Sign out anyway?`)
              )
                return;
              void getStore().signOut();
            }}
          >
            Sign out
          </button>
        </div>
      </section>
      {updateChip && <div style={{ textAlign: 'center', paddingTop: 16 }}>{updateChip}</div>}
      <p className="footer">{versionLine()}</p>
    </>
  );
}

// ---- Habits ---------------------------------------------------------------

function themeVars(section: string): CSSProperties {
  const t = sectionTheme(section);
  return { '--hue': t.hue, '--hue-2': t.hue2 } as CSSProperties;
}

function HabitsEditor({ habits }: { habits: Habit[] }) {
  const active = groupSections(habits.filter((h) => !h.archived));
  const archived = habits.filter((h) => h.archived).sort((a, b) => a.label.localeCompare(b.label));
  return (
    <section className="set-card" aria-labelledby="habits-h">
      <h2 id="habits-h">Habits</h2>
      <p className="note">Tap a name to rename it. Saved data stays attached.</p>
      {active.map((sec) => (
        <div className="set-group" key={sec.name} style={themeVars(sec.name)}>
          <h3>
            <span className="swatch" aria-hidden="true" />
            {sec.name}
          </h3>
          {sec.habits.map((h, i) => (
            <HabitRow key={h.id} habit={h} section={sec.habits} first={i === 0} last={i === sec.habits.length - 1} />
          ))}
        </div>
      ))}
      {archived.length > 0 && (
        <div className="set-group">
          <h3>Archived</h3>
          {archived.map((h) => (
            <div className="habit-row" key={h.id}>
              <span className="habit-name">
                {h.label}
                <span className="kind">
                  {h.section} · {TYPE_LABEL[h.input_type]}
                </span>
              </span>
              <button
                type="button"
                className="icon-btn press"
                aria-label={`Unarchive ${h.label}`}
                title="Unarchive"
                onClick={() => void getStore().updateHabit(h.id, { archived: false })}
              >
                <ArchiveRestore size={18} />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function HabitRow({ habit, section, first, last }: { habit: Habit; section: Habit[]; first: boolean; last: boolean }) {
  const store = getStore();
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(habit.label);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    await fn();
    setBusy(false);
  };

  const move = (dir: -1 | 1) =>
    run(async () => {
      for (const change of reorder(section, habit.id, dir)) {
        if (!(await store.updateHabit(change.id, { sort_order: change.sort_order }))) break;
      }
    });

  const rename = (e: FormEvent) => {
    e.preventDefault();
    const next = label.trim();
    if (!next || next === habit.label) {
      setEditing(false);
      setLabel(habit.label);
      return;
    }
    void run(async () => {
      if (await store.updateHabit(habit.id, { label: next })) setEditing(false);
    });
  };

  if (editing) {
    return (
      <form className="habit-row" onSubmit={rename}>
        <input
          className="input"
          style={{ flex: '1 1 10em' }}
          aria-label={`New name for ${habit.label}`}
          value={label}
          maxLength={60}
          autoFocus
          onChange={(e) => setLabel(e.target.value)}
        />
        <button type="submit" className="btn btn-small btn-primary" disabled={busy}>
          Save
        </button>
        <button
          type="button"
          className="btn btn-small"
          onClick={() => {
            setEditing(false);
            setLabel(habit.label);
          }}
        >
          Cancel
        </button>
      </form>
    );
  }

  return (
    <div className="habit-row">
      <button type="button" className="habit-name" onClick={() => setEditing(true)} aria-label={`Rename ${habit.label}`}>
        {habit.label}
        <span className="kind">{TYPE_LABEL[habit.input_type]}</span>
      </button>
      <span className="habit-actions">
        <button type="button" className="icon-btn press" aria-label={`Move ${habit.label} up`} disabled={busy || first} onClick={() => void move(-1)}>
          <ChevronUp size={18} />
        </button>
        <button type="button" className="icon-btn press" aria-label={`Move ${habit.label} down`} disabled={busy || last} onClick={() => void move(1)}>
          <ChevronDown size={18} />
        </button>
        <button
          type="button"
          className="icon-btn press"
          disabled={busy}
          aria-label={`Archive ${habit.label}`}
          title="Archive"
          onClick={() => void run(() => store.updateHabit(habit.id, { archived: true }))}
        >
          <Archive size={18} />
        </button>
      </span>
    </div>
  );
}

// ---- Add habit ------------------------------------------------------------

const NEW_SECTION = '__new__';

function AddHabit({ habits }: { habits: Habit[] }) {
  const sections = groupSections(habits.filter((h) => !h.archived)).map((s) => s.name);
  const [f, setF] = useState<HabitForm>({ ...EMPTY_FORM, section: sections[0] ?? '' });
  const [sectionPick, setSectionPick] = useState(sections[0] ?? NEW_SECTION);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<HabitForm>) => setF({ ...f, ...patch });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const built = buildHabit(f, habits);
    if (!built.ok) {
      setMessage(built.message);
      return;
    }
    setBusy(true);
    setMessage(null);
    const ok = await getStore().addHabit(built.habit);
    setBusy(false);
    if (ok) {
      setMessage(`Added “${built.habit.label}” to ${built.habit.section}. It’s on Today now.`);
      setF({ ...EMPTY_FORM, section: f.section });
    } else {
      setMessage('Not added. The sync chip has the server’s message.');
    }
  };

  const needsUnit = f.type === 'number' || f.type === 'stepper';
  const needsRange = f.type === 'number' || f.type === 'stepper' || f.type === 'rating';

  return (
    <section className="set-card" aria-labelledby="add-h">
      <h2 id="add-h">Add habit</h2>
      <form className="form-grid" onSubmit={submit}>
        <div className="field">
          <label htmlFor="add-label">Name</label>
          <input id="add-label" className="input" maxLength={60} value={f.label} onChange={(e) => set({ label: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="add-section">Section</label>
          <select
            id="add-section"
            className="input"
            value={sectionPick}
            onChange={(e) => {
              setSectionPick(e.target.value);
              set({ section: e.target.value === NEW_SECTION ? '' : e.target.value });
            }}
          >
            {sections.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
            <option value={NEW_SECTION}>New section…</option>
          </select>
          {sectionPick === NEW_SECTION && (
            <input
              className="input"
              aria-label="New section name"
              placeholder="New section name"
              maxLength={40}
              value={f.section}
              onChange={(e) => set({ section: e.target.value })}
            />
          )}
        </div>
        <div className="field">
          <span className="label" id="add-type">
            Type
          </span>
          <div className="pills" role="group" aria-labelledby="add-type">
            {ADDABLE_TYPES.map((t) => (
              <button key={t} type="button" aria-pressed={f.type === t} onClick={() => set({ type: t })}>
                {TYPE_LABEL[t]}
              </button>
            ))}
          </div>
        </div>
        {needsUnit && (
          <div className="form-row">
            <div className="field">
              <label htmlFor="add-unit">Unit</label>
              <input id="add-unit" className="input" placeholder="min, km, L…" value={f.unit} onChange={(e) => set({ unit: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="add-step">Step</label>
              <input
                id="add-step"
                className="input"
                inputMode="decimal"
                placeholder="1"
                value={f.step}
                onChange={(e) => set({ step: e.target.value })}
              />
            </div>
          </div>
        )}
        {needsRange && (
          <div className="form-row">
            <div className="field">
              <label htmlFor="add-min">Lowest</label>
              <input
                id="add-min"
                className="input"
                inputMode="decimal"
                placeholder={f.type === 'rating' ? '1' : f.type === 'stepper' ? '0' : 'none'}
                value={f.min}
                onChange={(e) => set({ min: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="add-max">Highest</label>
              <input
                id="add-max"
                className="input"
                inputMode="decimal"
                placeholder={f.type === 'rating' ? '5' : 'none'}
                value={f.max}
                onChange={(e) => set({ max: e.target.value })}
              />
            </div>
          </div>
        )}
        {f.type === 'select' && (
          <div className="field">
            <label htmlFor="add-options">Options, separated by commas</label>
            <input
              id="add-options"
              className="input"
              placeholder="Skipped, Light, Normal"
              value={f.options}
              onChange={(e) => set({ options: e.target.value })}
            />
          </div>
        )}
        <div className="field">
          <span className="label" id="add-pol">
            Counts as
          </span>
          <div className="pills" role="group" aria-labelledby="add-pol">
            {(['good', 'neutral', 'bad'] as Polarity[]).map((p) => (
              <button key={p} type="button" aria-pressed={f.polarity === p} onClick={() => set({ polarity: p })}>
                {p === 'good' ? 'Good' : p === 'bad' ? 'Bad' : 'Neutral'}
              </button>
            ))}
          </div>
        </div>
        <p className="note">New habits appear on Today straight away and aren’t scored.</p>
        {message && (
          <p className={message.startsWith('Added') ? 'note' : 'error-text'} role="status">
            {message}
          </p>
        )}
        <div>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Adding…' : 'Add habit'}
          </button>
        </div>
      </form>
    </section>
  );
}

// ---- Scoring (read-only) --------------------------------------------------

function Scoring({ today }: { today: string }) {
  const s = useApp();
  const rules = rulesOn(s.rules, today).sort((a, b) => a.meter_slot - b.meter_slot || a.label.localeCompare(b.label));
  const slots = [...new Set(rules.map((r) => r.meter_slot))];
  return (
    <section className="set-card" aria-labelledby="scoring-h">
      <h2 id="scoring-h">Scoring</h2>
      <div>
        {slots.map((slot) => (
          <div className="rule-slot" key={slot}>
            <span className="n">{slot}</span>
            <span>
              {rules
                .filter((r) => r.meter_slot === slot)
                .map((r) => `${r.label} ${formatPoints(r.points)}`)
                .join(' · ')}
            </span>
          </div>
        ))}
      </div>
      <p className="note">
        To change scoring, ask Claude — for example, ‘move the wake target to 7:30 from tomorrow’. Past days keep the score
        they earned.
      </p>
    </section>
  );
}
