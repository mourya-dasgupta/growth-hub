// Server errors are shown in full (CLAUDE.md rule 6): message, code, details and hint.

export interface AppError {
  code: string;
  message: string;
  details?: string | null;
  hint?: string | null;
  status?: number;
}

export type ErrorAction =
  | 'drop' //    22023, 23514: the server rejected the value; show its message, drop the edit
  | 'retry' //   network error or 5xx: keep it and retry later
  | 'auth' //    not signed in: keep the queue, show sign-in
  | 'block'; //  anything else (42501 is a bug): show it in full, don't retry automatically

export function classify(err: AppError): ErrorAction {
  if (err.code === '22023' || err.code === '23514') return 'drop';
  if (err.code === '28000') return 'auth';
  // An expired or missing token: PostgREST's JWT errors, or a 401.
  if (err.code === 'PGRST301' || err.code === 'PGRST302' || err.code === 'PGRST303' || err.status === 401) return 'auth';
  if (isNetworkError(err)) return 'retry';
  if (err.status !== undefined && err.status >= 500) return 'retry';
  return 'block';
}

export function isNetworkError(err: AppError): boolean {
  if (err.status === 0) return true;
  return /failed to fetch|networkerror|network request failed|load failed|fetch failed|the internet connection appears to be offline/i.test(
    err.message,
  );
}

/** Normalise whatever supabase-js (or fetch) threw or returned. */
export function toAppError(e: unknown, status?: number): AppError {
  if (e && typeof e === 'object') {
    const o = e as Record<string, unknown>;
    const message = typeof o.message === 'string' ? o.message : String(e);
    return {
      code: typeof o.code === 'string' ? o.code : '',
      message,
      details: typeof o.details === 'string' ? o.details : null,
      hint: typeof o.hint === 'string' ? o.hint : null,
      status: typeof o.status === 'number' ? o.status : status,
    };
  }
  return { code: '', message: String(e), status };
}

/** The whole error as text, never truncated. */
export function describe(err: AppError): string {
  const parts = [err.message];
  if (err.code) parts.push(`code ${err.code}`);
  if (err.status) parts.push(`HTTP ${err.status}`);
  if (err.details) parts.push(`details: ${err.details}`);
  if (err.hint) parts.push(`hint: ${err.hint}`);
  return parts.join(' · ');
}
