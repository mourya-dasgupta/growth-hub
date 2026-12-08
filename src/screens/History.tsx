export function History({ today, onOpen }: { today: string; onOpen: (d: string) => void }) {
  return (
    <>
      <h1 className="page-title">History</h1>
      <p className="note">Coming in the next update.</p>
      <button type="button" className="btn" onClick={() => onOpen(today)}>
        Back to today
      </button>
    </>
  );
}
