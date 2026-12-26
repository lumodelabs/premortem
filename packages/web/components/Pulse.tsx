import type { CSSProperties } from 'react';
import { type Beat, type Run, paths, runFor } from '../lib/pulse';

type Props = {
  /** Leave out for a plain stretch of line. */
  beat?: Beat;
  /** The line above the beat, in px. Always solid. */
  lead?: number;
  /** The line below the beat. Follows from the beat when left out. */
  run?: Run;
  /** Position in the order the line is drawn in. */
  at?: number;
};

/** One stretch of the pulse. Stack them in `lane` grids and they join into one line down the page. */
export function Pulse({ beat, lead = 0, run, at }: Props) {
  const p = beat && paths[beat];
  const rest = run ?? (beat ? runFor[beat] : 'solid');
  return (
    <div aria-hidden data-beat={beat} data-lead={lead || undefined} className={at === undefined ? 'pulse' : 'pulse pulse-run'} style={{ '--i': at } as CSSProperties}>
      {p && lead > 0 && <i className="run-solid" style={{ top: 0, height: lead, bottom: 'auto' }} />}
      {p && (
        <svg viewBox="0 0 200 124" preserveAspectRatio="none" style={{ top: lead }}>
          <path d={p.line} className={beat === 'faint' || beat === 'writing' ? 'faint' : undefined} />
          {beat === 'writing' && <path d={p.line} className="writing" />}
          {p.flat && <path d={p.flat} className="flat" />}
        </svg>
      )}
      <i className={`run-${rest}`} style={{ top: p ? `calc(${lead}px + var(--beat))` : 0 }} />
    </div>
  );
}
