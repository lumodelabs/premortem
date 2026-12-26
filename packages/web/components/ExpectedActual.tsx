import type { Failure } from '../lib/types';
import { compare } from '../lib/format';

/** The two values that do not match, side by side, as large as they can be. */
export function ExpectedActual({ failure, network }: { failure: Failure; network: string }) {
  const c = compare(failure, network);
  if (!c) return null;
  const long = Math.max(c.expected.length, c.actual.length) > 8;
  const size = long ? 'title-3 wide:text-[22px] [overflow-wrap:anywhere]' : 'number';
  const cell = `flex flex-col gap-1 bg-panel px-4 py-4 wide:px-6 wide:py-5 ${long ? 'justify-start' : 'justify-between'}`;
  return (
    <dl className={`grid gap-px overflow-hidden rounded-panel ${long ? 'wide:grid-cols-2' : 'grid-cols-2'}`}>
      {([[c.labels[0], c.expected, ''], [c.labels[1], c.actual, 'text-dead']] as const).map(([label, value, tone]) => (
        <div key={label} className={cell}>
          <dt className="text-mute">{label}</dt>
          <dd className={`${size} ${tone}`}>{value}{c.field && <code className="block code font-normal tracking-normal text-mute">{c.field}</code>}</dd>
        </div>
      ))}
    </dl>
  );
}
