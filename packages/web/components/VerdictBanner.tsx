'use client';
import { type ReactNode, useEffect, useRef } from 'react';
import type { Beat, Run } from '../lib/pulse';
import { Pulse } from './Pulse';

type Props = { title: string; meta?: string; children?: ReactNode; /** Shown under the title on a phone. On desktop they sit in the header. */ actions?: ReactNode; beat?: Beat; run?: Run };

/** The answer, in one line. Every screen starts with one. */
export function VerdictBanner({ title, meta, children, actions, beat, run }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  // A new answer takes the focus, so it is read out and the next Tab starts here. Not on the first page load.
  useEffect(() => { if (navigator.userActivation?.hasBeenActive) heading.current?.focus({ preventScroll: true }); }, [title]);
  return (
    <section className="lane" aria-live="polite">
      <Pulse beat={beat} lead={beat ? 40 : 0} run={run} at={0} />
      <div className="flex min-h-44 flex-col justify-center gap-2 py-9">
        <h1 ref={heading} tabIndex={-1} className="title-1 outline-none">{title}</h1>
        {children}
        {meta && <p className="text-mute">{meta}</p>}
        {actions && <div className="mt-3 flex flex-wrap gap-2.5 wide:hidden">{actions}</div>}
      </div>
    </section>
  );
}
