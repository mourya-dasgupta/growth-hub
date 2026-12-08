import { addDays, shortDate, weekday } from '../lib/dates';
import { lastDays, streak, streakText } from '../lib/history';
import { formatScore } from '../lib/meter';
import { getStore, useApp } from '../lib/store';
import { MiniMeter } from '../components/Meter';
import { SyncChip } from '../components/SyncChip';

export function History({ today, onOpen }: { today: string; onOpen: (d: string) => void }) {
  const s = useApp();
  const store = getStore();
  const isLogged = (d: string) => !!s.days[d] || s.sync.queue.some((q) => q.date === d);
  const known = (d: string) => !!s.days[d] || (s.knownFrom !== null && d >= s.knownFrom);
  const st = streak(today, isLogged, s.knownFrom);

  return (
    <>
      <div className="day-row">
        <h1 className="page-title">History</h1>
        <SyncChip />
      </div>
      <p className="streak">{streakText(st)}</p>
      <ul className="hist">
        {lastDays(today).map((d) => {
          const row = s.days[d];
          const view = store.view(d);
          const waiting = !row && view.pending;
          return (
            <li key={d}>
              <button type="button" onClick={() => onOpen(d)}>
                <span className="when">
                  {d === today ? 'Today' : d === addDays(today, -1) ? 'Yesterday' : weekday(d).slice(0, 3)}{' '}
                  <span className="dim">{shortDate(d, today)}</span>
                  {view.dayType && <span className="pill">{view.dayType}</span>}
                </span>
                {row ? (
                  <span className="score">
                    {formatScore(row.score)}
                    {view.pending ? '…' : ''}
                  </span>
                ) : waiting ? (
                  <span className="score dim">waiting</span>
                ) : d < today && known(d) ? (
                  <span className="not-logged">not logged</span>
                ) : (
                  <span className="score faint">{known(d) ? '–' : '?'}</span>
                )}
                {row && <MiniMeter breakdown={row.score_breakdown} />}
              </button>
            </li>
          );
        })}
      </ul>
      {s.knownFrom === null && <p className="note">Connect once to load your history.</p>}
    </>
  );
}
