import type { ReactNode } from 'react';
import type { Failure, Snippet } from '../lib/types';
import { goToStep, refLabel } from '../lib/format';
import { ExpectedActual } from './ExpectedActual';
import { Icon } from './Icon';
import { drawer, inline, link } from './ui';

function CodeLines({ snippet }: { snippet: Snippet }) {
  return (
    <figure className="mb-3 overflow-hidden rounded-panel bg-panel">
      <figcaption className="px-5 pt-4 code text-mute">tx.json, {snippet.path}</figcaption>
      <div className="overflow-x-auto py-3 code" tabIndex={0} role="region" aria-label="The line in your transaction">
        {snippet.lines.map((l) => (
          <div key={l.n} className={`flex w-max min-w-full ${l.hit ? 'font-semibold text-dead' : ''}`}>
            <span className="w-14 flex-none pl-5 select-none">{l.n}</span><pre className="font-mono pr-5">{l.text}</pre>
          </div>
        ))}
      </div>
    </figure>
  );
}

/** Why one step fails, and what to do about it. Sits right under its step, next to the flat line. */
export function FailureCard({ failure: f, network, snippet, details }: { failure: Failure; network: string; snippet?: Snippet; details: ReactNode }) {
  const more = <Icon name="open" className="size-[18px] transition-transform duration-200 group-open:rotate-180" />;
  return (
    <article className="flex flex-col gap-6 pb-10 wide:pb-14">
      <div className="flex flex-col gap-2">
        <h2 className="title-2">{f.title}</h2>
        <p className="text-pretty [overflow-wrap:anywhere]">{f.explanation.summary}</p>
      </div>
      <ExpectedActual failure={f} network={network} />
      <div className="grid gap-x-10 gap-y-6 wide:grid-cols-2">
        <div><h3 className="label">What to do</h3><p className="text-pretty [overflow-wrap:anywhere]">{f.explanation.fix}</p></div>
        <div><h3 className="label">Likely cause</h3><p className="text-pretty text-mute">{f.explanation.likelyCause}</p></div>
      </div>
      <div className="flex flex-col gap-1 text-mute">
        <p>{f.origin === 'ledger' ? 'Reported by the Mina ledger as' : 'Found by our own check, before the ledger ran, as'} <code className="code text-ink [overflow-wrap:anywhere]">{f.code}</code></p>
        {f.cancelledAccountUpdates.length > 0 && (
          <p>Also cancelled because of this: {f.cancelledAccountUpdates.slice(0, 5).map((n, i) => (
            <span key={n}>{i > 0 && ', '}<button type="button" data-go={n} className={`${inline} text-ink`} onClick={() => goToStep(n)}>{refLabel(n).toLowerCase()}</button></span>
          ))}{f.cancelledAccountUpdates.length > 5 && ` and ${f.cancelledAccountUpdates.length - 5} more`}</p>
        )}
      </div>
      <div className="flex flex-wrap gap-x-7">
        {snippet && <details className={drawer}><summary className={link}>Show it in the JSON{more}</summary><CodeLines snippet={snippet} /></details>}
        <details className={drawer}><summary className={link}>All details{more}</summary>{details}</details>
      </div>
    </article>
  );
}
