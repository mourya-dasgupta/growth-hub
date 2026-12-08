import { useEffect, useRef, useState } from 'react';
import { errorLines, getStore, syncChip, useApp } from '../lib/store';
import { describe } from '../lib/errors';
import { formatIST } from '../lib/version';

export function SyncChip() {
  const s = useApp();
  const [open, setOpen] = useState(false);
  const chipRef = useRef<HTMLButtonElement>(null);
  const chip = syncChip(s);
  return (
    <>
      <button
        ref={chipRef}
        type="button"
        className={`sync-chip press sync-${chip.kind}`}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={`Sync: ${chip.text}. Show details`}
      >
        <span className="dot" aria-hidden="true" />
        {chip.text}
      </button>
      <span className="sr-only" role="status">
        {chip.kind === 'error' ? 'A save failed. Open sync details.' : ''}
      </span>
      {open && (
        <SyncSheet
          onClose={() => {
            setOpen(false);
            chipRef.current?.focus();
          }}
        />
      )}
    </>
  );
}

function SyncSheet({ onClose }: { onClose: () => void }) {
  const s = useApp();
  const store = getStore();
  const lines = errorLines(s);
  const blocked = s.sync.halted === 'blocked' ? s.sync.queue[0] : undefined;
  const n = s.sync.queue.length;
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="sync-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="sync-title">Sync</h2>
        <p className="note">
          {n === 0 ? 'Everything is saved.' : `${n} edit${n === 1 ? '' : 's'} waiting to reach the server.`}
          {!s.online || s.sync.networkDown ? ' No connection right now; they will be sent when it is back.' : ''}
          {s.sync.halted === 'auth' ? ' Sign in again to send them.' : ''}
        </p>
        {s.sync.lastSyncedAt && <p className="note">Last saved {formatIST(s.sync.lastSyncedAt)}.</p>}
        {lines.length > 0 && (
          <>
            <h2>Errors</h2>
            <ul>
              {lines.map((l, i) => (
                <li key={i} className="error-text">
                  {l}
                </li>
              ))}
            </ul>
          </>
        )}
        {blocked && (
          <p className="error-text">
            The queue stopped at {blocked.key} on {blocked.date}. Try again, or discard that one edit.
          </p>
        )}
        {s.loadError && <p className="error-text">{describe(s.loadError)}</p>}
        <div className="sheet-actions">
          {n > 0 && (
            <button type="button" className="btn" onClick={() => store.syncer.resume()}>
              Try again now
            </button>
          )}
          {blocked && (
            <button type="button" className="btn btn-danger" onClick={() => store.syncer.discardFirst()}>
              Discard that edit
            </button>
          )}
          {lines.length > 0 && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                store.dismissErrors();
                onClose();
              }}
            >
              Clear errors
            </button>
          )}
          <button ref={closeRef} type="button" className="btn btn-primary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
