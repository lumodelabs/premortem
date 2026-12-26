import { cuts, letters, symbol } from '../lib/logo';

/** "pre" is alive, "mortem" is a flat line. The small cut has a heavier line. */
export function Wordmark({ width = 132 }: { width?: number }) {
  const c = width < 200 ? cuts.small : cuts.large;
  return (
    <svg viewBox={c.viewBox} width={width} height={Math.round(width / c.ratio)} role="img" aria-label="premortem" className="block flex-none">
      <path fill="currentColor" d={letters + c.beat} />
      <path className="fill-dead" d={c.flat} />
    </svg>
  );
}

export function Symbol({ size = 32 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} role="img" aria-label="premortem" className="block flex-none">
      <rect width="32" height="32" rx="7" fill="#111" />
      <path fill="#fff" d={symbol.beat} />
      <path fill="#ff5247" d={symbol.flat} />
    </svg>
  );
}
