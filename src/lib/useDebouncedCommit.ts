import { useCallback, useEffect, useRef } from 'react';

/**
 * Calls `commit` once input settles for `ms`, or straight away on flush().
 * A pending commit still happens if the component unmounts (e.g. the date changes).
 */
export function useDebouncedCommit<T>(commit: (v: T) => void, ms: number) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<{ v: T } | null>(null);
  const commitRef = useRef(commit);
  useEffect(() => {
    commitRef.current = commit;
  }, [commit]);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const p = pending.current;
    pending.current = null;
    if (p) commitRef.current(p.v);
  }, []);

  const schedule = useCallback(
    (v: T) => {
      pending.current = { v };
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, ms);
    },
    [flush, ms],
  );

  const cancel = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    pending.current = null;
  }, []);

  useEffect(() => flush, [flush]);

  return { schedule, flush, cancel };
}
