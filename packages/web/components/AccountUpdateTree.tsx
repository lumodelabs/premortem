import type { CSSProperties, ReactNode } from 'react';
import type { AccountUpdateRef } from '../lib/types';
import { plural, refLabel } from '../lib/format';
import { beatFor } from '../lib/pulse';
import { AccountUpdateRow, type Step } from './AccountUpdateRow';
import { Icon } from './Icon';
import { Pulse } from './Pulse';
import { StatusChip } from './StatusChip';

type Props = {
  steps: Step[];
  /** Everything about a step, shown when it is opened. */
  detailsFor: (ref: AccountUpdateRef) => ReactNode;
  /** The reason under a failed step. */
  failureFor: (ref: AccountUpdateRef, details: ReactNode) => ReactNode;
  /** Position of the first step in the order the line is drawn in. */
  from?: number;
};

/** More steps than this and the rows get lower, and runs of the same status fold into one row. */
const many = 8;
const fold = 4;

/** The whole transaction, top to bottom, on one line. */
export function AccountUpdateTree({ steps, detailsFor, failureFor, from = 1 }: Props) {
  const tight = steps.length > many;
  const groups: Step[][] = [];
  for (const s of steps) {
    const last = groups[groups.length - 1];
    const first = last?.[0];
    if (tight && last && first && s.ref !== 'fee-payer' && first.ref !== 'fee-payer' && s.status !== 'failed' && first.status === s.status) last.push(s);
    else groups.push([s]);
  }
  const row = (s: Step, at: number) => {
    const details = detailsFor(s.ref);
    return <AccountUpdateRow key={s.ref} step={s} at={at} tight={tight} details={details}>{s.status === 'failed' ? failureFor(s.ref, details) : undefined}</AccountUpdateRow>;
  };
  return (
    <ol aria-label="Steps in this transaction">
      {groups.flatMap((g, i) => {
        const at = Math.min(from + i, 7);
        const head = g[0]!, tail = g[g.length - 1]!;
        if (g.length < fold) return g.map((s) => row(s, at));
        return [(
          <li key={`fold-${head.ref}`}>
            <details className="group/fold">
              <summary className="lane group-open/fold:[--beat:56px]" style={{ '--beat': '84px' } as CSSProperties}>
                <Pulse beat={beatFor[head.status]} at={at} />
                <span className="grid min-h-(--beat) grid-cols-[minmax(0,1fr)_auto] content-center items-center gap-x-4 border-t border-rule">
                  <span className="title-3">Updates {head.ref} to {tail.ref}</span>
                  <span className="flex items-center gap-2 wide:row-span-2"><StatusChip status={head.status} /><Icon name="open" className="size-[18px] text-mute transition-transform duration-200 group-open/fold:rotate-180" /></span>
                  <span className="text-mute">{plural(g.length, 'step')}</span>
                </span>
              </summary>
              <ol>{g.map((s) => row(s, at))}</ol>
            </details>
          </li>
        )];
      })}
    </ol>
  );
}
