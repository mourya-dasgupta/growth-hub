import { useState, type FormEvent } from 'react';
import { describe, type AppError } from '../lib/errors';
import { getStore } from '../lib/store';

export function SignIn({ reason }: { reason?: string }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
      <h1>Growth Hub</h1>
      <p>{reason ?? 'Sign in once on this device.'}</p>
      <div className="field">
        <label htmlFor="email">Email</label>
        <input
          id="email"
          className="input"
          type="email"
          autoComplete="username"
          inputMode="email"
          autoCapitalize="none"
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
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      {error && (
        <p className="error-text" role="alert">
          {error.code === 'invalid_credentials' || /invalid login credentials/i.test(error.message)
            ? `Wrong email or password. (${describe(error)})`
            : describe(error)}
        </p>
      )}
      <button className="btn btn-primary" type="submit" disabled={busy}>
        {busy ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  );
}
