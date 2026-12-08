// The service worker and the "Update ready" chip (SPEC 7).
// A new version is applied automatically on a cold start (within the first few
// seconds, before any tap), or when the owner taps the chip. Never mid-edit.
import { useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

import { canApplySilently } from './updatePolicy';

const loadedAt = Date.now();

function isEditing(): boolean {
  const el = document.activeElement;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA');
}

export function useUpdateChip() {
  const interacted = useRef(false);
  const [applying, setApplying] = useState(false);
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      // Check for a new version hourly and whenever the app comes back to the foreground.
      setInterval(() => void reg.update().catch(() => {}), 60 * 60_000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') void reg.update().catch(() => {});
      });
    },
  });

  useEffect(() => {
    const mark = () => {
      interacted.current = true;
    };
    window.addEventListener('pointerdown', mark, { once: true });
    window.addEventListener('keydown', mark, { once: true });
    return () => {
      window.removeEventListener('pointerdown', mark);
      window.removeEventListener('keydown', mark);
    };
  }, []);

  useEffect(() => {
    if (needRefresh && canApplySilently(Date.now(), loadedAt, interacted.current, isEditing())) {
      void updateServiceWorker(true);
    }
  }, [needRefresh, updateServiceWorker]);

  const apply = () => {
    // Commit any half-typed value first: blur saves it to the queue in localStorage.
    (document.activeElement as HTMLElement | null)?.blur?.();
    setApplying(true);
    setTimeout(() => void updateServiceWorker(true), 300);
  };

  if (!needRefresh) return null;
  return (
    <button type="button" className="update-chip" onClick={apply} disabled={applying}>
      {applying ? 'Updating…' : 'Update ready · tap to refresh'}
    </button>
  );
}
