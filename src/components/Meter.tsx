import type { BreakdownItem } from '../types';
import { formatScore, openLine, segments } from '../lib/meter';

export function Meter({ breakdown, score, pending }: { breakdown: BreakdownItem[]; score: number; pending: boolean }) {
  const segs = segments(breakdown);
  const line = openLine(breakdown);
  return (
    <>
      <div className={`meter ${pending ? 'pending' : ''}`}>
        <div className="segments" role="img" aria-label={`Score ${formatScore(score)} out of 10${pending ? ', updating' : ''}`}>
          {segs.map((s, i) => (
            <span key={i} className={`seg seg-${s}`} />
          ))}
        </div>
        <span className="total" aria-hidden="true">
          {formatScore(score)} <small>/ 10</small>
        </span>
      </div>
      <p className={`open-line ${line === 'Full day.' ? 'full' : ''}`}>{line}</p>
    </>
  );
}

export function MiniMeter({ breakdown }: { breakdown: BreakdownItem[] }) {
  return (
    <span className="dots" aria-hidden="true">
      {segments(breakdown).map((s, i) => (
        <span key={i} className={`dot dot-${s}`} />
      ))}
    </span>
  );
}
