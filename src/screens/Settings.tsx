import type { ReactNode } from 'react';
import { getStore, useApp } from '../lib/store';
import { versionLine } from '../lib/version';

export function Settings({ today, updateChip }: { today: string; updateChip?: ReactNode }) {
  const s = useApp();
  void today;
  return (
    <>
      <h1 className="page-title">Settings</h1>
      <section className="set-section">
        <h2>Account</h2>
        <p className="note">{s.email}</p>
        <button
          type="button"
          className="btn"
          onClick={() => {
            const n = s.sync.queue.length;
            if (n > 0 && !window.confirm(`${n} edit${n === 1 ? ' has' : 's have'} not synced yet and will be lost. Sign out anyway?`))
              return;
            void getStore().signOut();
          }}
        >
          Sign out
        </button>
      </section>
      {updateChip && <div style={{ textAlign: 'center', paddingTop: 16 }}>{updateChip}</div>}
      <p className="footer">{versionLine()}</p>
    </>
  );
}
