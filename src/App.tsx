import { CalendarCheck2, History as HistoryIcon, Settings2 } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { localDate } from './lib/dates';
import { useUpdateChip } from './lib/pwa';
import { getStore, useApp } from './lib/store';
import { Today } from './screens/Today';
import { History } from './screens/History';
import { Settings } from './screens/Settings';
import { SignIn } from './screens/SignIn';
import { LoadFailed, Loading, NotConfigured } from './screens/Status';

type Tab = 'today' | 'history' | 'settings';

const TABS = [
  { id: 'today', label: 'Today', Icon: CalendarCheck2 },
  { id: 'history', label: 'History', Icon: HistoryIcon },
  { id: 'settings', label: 'Settings', Icon: Settings2 },
] as const;

/** The local date, refreshed when the clock passes midnight or the app returns to the foreground. */
function useToday(): string {
  const [today, setToday] = useState(localDate());
  useEffect(() => {
    const tick = () => setToday(localDate());
    const id = setInterval(tick, 30_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return today;
}

export function App() {
  const s = useApp();
  const updateChip = useUpdateChip();
  const today = useToday();
  const [tab, setTab] = useState<Tab>('today');
  const [date, setDate] = useState(today);
  const [lastToday, setLastToday] = useState(today);

  // When the day rolls over, follow it if the owner was looking at "today".
  if (today !== lastToday) {
    setLastToday(today);
    if (date === lastToday) setDate(today);
  }

  useEffect(() => {
    const store = getStore();
    const online = () => store.setOnline(true);
    const offline = () => store.setOnline(false);
    const focus = () => {
      if (document.visibilityState === 'visible') store.regainedFocus();
    };
    window.addEventListener('online', online);
    window.addEventListener('offline', offline);
    window.addEventListener('focus', focus);
    document.addEventListener('visibilitychange', focus);
    return () => {
      window.removeEventListener('online', online);
      window.removeEventListener('offline', offline);
      window.removeEventListener('focus', focus);
      document.removeEventListener('visibilitychange', focus);
    };
  }, []);

  let body: ReactNode;
  if (s.phase === 'not-configured') body = <NotConfigured />;
  else if (s.phase === 'loading') body = <Loading />;
  else if (s.phase === 'load-failed') body = <LoadFailed error={s.loadError} />;
  else if (s.phase === 'signed-out') body = <SignIn />;
  else if (s.sync.halted === 'auth')
    body = <SignIn reason="Your session ended. Sign in again; your unsent edits are kept and will be sent." />;

  if (body) return <div className="app">{body}</div>;

  return (
    <>
      <div className="app">
        {tab === 'today' && <Today date={date} today={today} onDate={setDate} extraChip={updateChip} />}
        {tab === 'history' && (
          <History
            today={today}
            onOpen={(d) => {
              setDate(d);
              setTab('today');
            }}
          />
        )}
        {tab === 'settings' && <Settings today={today} updateChip={updateChip} />}
      </div>
      <nav className="tabbar" aria-label="Main">
          {TABS.map(({ id: t, label, Icon }) => (
            <button
              key={t}
              type="button"
              className="tab press"
              aria-current={tab === t ? 'page' : undefined}
              onClick={() => {
                if (t === 'today' && tab === 'today') setDate(today);
                setTab(t);
                window.scrollTo(0, 0);
              }}
            >
              <Icon size={18} strokeWidth={2.3} aria-hidden="true" />
              {label}
            </button>
          ))}
      </nav>
    </>
  );
}
