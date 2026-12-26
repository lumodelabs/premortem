'use client';
import type { CSSProperties, ReactNode } from 'react';
import type { AccountUpdateRef, Authorization, UpdateStatus } from '../lib/types';
import { goToStep, isMina, refLabel, stepId } from '../lib/format';
import { beatFor } from '../lib/pulse';
import { AuthChip } from './AuthChip';
import { Icon } from './Icon';
import { KeyChip } from './KeyChip';
import { Pulse } from './Pulse';
import { StatusChip } from './StatusChip';
import { inline } from './ui';

export type Step = {
  ref: AccountUpdateRef;
  publicKey: string;
  tokenId?: string;
  /** "-1 MINA" for an update, "0.1 MINA fee" for the fee payer. Shown as given. */
  amount: string;
  authorization: Authorization;
  status: UpdateStatus;
  /** Nesting, from callDepth in the submitted tx JSON. */
  depth: number;
  /** The step that made this one cancel. */
  cause?: AccountUpdateRef;
};

/** The name, the account and the status. Used closed, open, and above a failure. */
function Line({ step: s, tight, chevron }: { step: Step; tight?: boolean; chevron?: boolean }) {
  return (
    <span className={`grid min-h-(--beat) grid-cols-[minmax(0,1fr)_auto] content-center items-center gap-x-4 pt-2.5 ${s.cause !== undefined && !tight ? 'pb-8 wide:pb-2.5' : 'pb-2.5'}`} style={{ '--in': Math.min(s.depth, 5) } as CSSProperties}>
      <span className="flex items-center gap-1.5 pl-[calc(var(--in)*10px)] title-3 wide:pl-[calc(var(--in)*22px)]">{s.depth > 0 && <Icon name="nested" className="size-4 text-mute" />}{refLabel(s.ref)}</span>
      <span className={`flex items-center gap-2 wide:row-span-2 ${s.cause !== undefined && !tight ? 'wide:-translate-y-3' : ''}`}><StatusChip status={s.status} />{chevron && <Icon name="open" className="size-[18px] text-mute transition-transform duration-200 group-open:rotate-180" />}</span>
      <span className="col-span-2 flex flex-wrap gap-x-4 code text-mute wide:col-span-1 wide:pl-[calc(var(--in)*22px)]">
        <KeyChip publicKey={s.publicKey} plain /><span className="whitespace-nowrap">{s.amount}</span><AuthChip authorization={s.authorization} />
        {s.tokenId && !isMina(s.tokenId) && <span className="whitespace-nowrap text-unsure">custom token</span>}
      </span>
    </span>
  );
}

/** One step: its beat on the left, its facts on the right. A failed step carries its reason (`children`) and is always open. */
export function AccountUpdateRow({ step: s, at, tight, details, children }: { step: Step; at: number; tight?: boolean; details: ReactNode; children?: ReactNode }) {
  return (
    <li id={stepId(s.ref)} tabIndex={-1} className="lane outline-none" style={tight ? { '--beat': '84px' } as CSSProperties : undefined}>
      <Pulse beat={beatFor[s.status]} at={at} />
      <div className="relative min-w-0 border-t border-rule">
        {children ? <><Line step={s} tight={tight} />{children}</> : (<>
          {s.cause !== undefined && !tight && (
            <span className="absolute top-[76px] left-0 text-mute wide:top-[62px] wide:right-[26px] wide:left-auto">because of <button type="button" data-go={s.cause} className={inline} onClick={() => goToStep(s.cause!)}>{refLabel(s.cause).toLowerCase()}</button></span>
          )}
          <details className="group">
            <summary><Line step={s} tight={tight} chevron /></summary>
            <div className="pb-6">{s.cause !== undefined && <p className="pb-4 text-mute">It did nothing wrong. A transaction passes as a whole or not at all, so this step stopped with {refLabel(s.cause).toLowerCase()}.</p>}{details}</div>
          </details>
        </>)}
      </div>
    </li>
  );
}
