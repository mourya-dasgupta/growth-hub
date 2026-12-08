import { describe, type AppError } from '../lib/errors';
import { getStore } from '../lib/store';
import { versionLine } from '../lib/version';

export function NotConfigured() {
  return (
    <div className="center-screen">
      <h1 className="brand">Not configured yet</h1>
      <p>
        The app doesn’t know which Supabase project to use. <code>config/supabase.public.json</code> still holds
        placeholder values; ask Claude to fill in the project URL and publishable key.
      </p>
      <p className="footer">{versionLine()}</p>
    </div>
  );
}

export function Loading() {
  return (
    <div className="center-screen" aria-busy="true">
      <h1 className="brand">Growth Hub</h1>
      <p>Loading…</p>
    </div>
  );
}

export function LoadFailed({ error }: { error: AppError | null }) {
  return (
    <div className="center-screen">
      <h1 className="brand">Can’t load</h1>
      <p>The app couldn’t reach your data, and there is no copy on this device yet.</p>
      {error && <p className="error-text">{describe(error)}</p>}
      <button type="button" className="btn btn-primary" onClick={() => void getStore().refresh()}>
        Try again
      </button>
      <button type="button" className="btn" onClick={() => void getStore().signOut()}>
        Sign out
      </button>
      <p className="footer">{versionLine()}</p>
    </div>
  );
}
