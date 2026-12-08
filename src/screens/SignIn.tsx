import { useState, type FormEvent } from 'react';
import { config } from '../config';
import { describe, type AppError } from '../lib/errors';
import { getStore } from '../lib/store';
import { versionLine } from '../lib/version';

/** The project's short id, e.g. 'sfeywfzmtstrufybqhmj' from its URL. Public, like the URL itself. */
export function projectRef(url: string = config.url): string {
  try {
    return new URL(url).hostname.split('.')[0] ?? url;
  } catch {
    return url;
  }
}

export function isWrongCredentials(e: AppError): boolean {
  return e.code === 'invalid_credentials' || /invalid login credentials/i.test(e.message);
}

export function SignIn({ reason }: { reason?: string }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AppError | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const err = await getStore().signIn(email.trim(), password);
    setBusy(false);
    if (err) setError(err);
  };

  return (
    <form className="center-screen" onSubmit={submit}>
      <h1 className="brand">Growth Hub</h1>
      <p>{reason ?? 'Sign in once on this device.'}</p>
      <div className="glass-card">
        <div className="field">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            className="input"
            type="email"
            autoComplete="username"
            inputMode="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            className="input"
            type={show ? 'text' : 'password'}
            autoComplete="current-password"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <label className="checkline">
            <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
            Show password
          </label>
        </div>
        {error && (
          <div role="alert" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <p className="error-text">
              {isWrongCredentials(error) ? `Wrong email or password. (${describe(error)})` : describe(error)}
            </p>
            {isWrongCredentials(error) && (
              <p className="note">
                Supabase has no user with this email and password in project{' '}
                <span className="mono">{projectRef()}</span>. Check the password with Show password. In the Supabase
                dashboard, open that project, then Authentication → Users: the user must be there, made with “Create new
                user” (an invited user has no password yet).
              </p>
            )}
          </div>
        )}
        <button className="btn btn-primary press" type="submit" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </div>
      <p className="footer">
        Project {projectRef()} · {versionLine()}
      </p>
    </form>
  );
}
