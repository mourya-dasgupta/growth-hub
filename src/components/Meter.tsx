import type { CSSProperties } from 'react';
import type { BreakdownItem } from '../types';
import { formatScore, segments } from '../lib/meter';
import { SEGMENT_COLOURS } from '../lib/theme';

/** The day's score as the server returned it, and the ten-segment meter. */
export function ScoreCard({ breakdown, score, pending }: { breakdown: BreakdownItem[]; score: number; pending: boolean }) {
  const segs = segments(breakdown);
  return (
    <div className={`score-card ${pending ? 'pending' : ''}`}>
      <span className="score-num mono" aria-hidden="true">
        <span className="score-big">{formatScore(score)}</span>
        <span className="score-of">/10</span>
      </span>
      <div className="segments" role="img" aria-label={`Score ${formatScore(score)} out of 10${pending ? ', updating' : ''}`}>
        {segs.map((s, i) => (
          <span key={i} className={`seg seg-${s}`} style={{ '--seg': SEGMENT_COLOURS[i] } as CSSProperties} />
        ))}
      </div>
    </div>
  );
}

export function MiniMeter({ breakdown }: { breakdown: BreakdownItem[] }) {
  return (
    <span className="dots" aria-hidden="true">
      {segments(breakdown).map((s, i) => (
        <span key={i} className={`dot dot-${s}`} style={{ '--seg': SEGMENT_COLOURS[i] } as CSSProperties} />
      ))}
    </span>
  );
}
