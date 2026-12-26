'use client';
import { type ReactNode, useState } from 'react';
import type { SimulationResult } from '../lib/types';
import { plural, refLabel } from '../lib/format';
import type { Run } from '../lib/pulse';
import { Icon } from './Icon';
import { Pulse } from './Pulse';
import { btn } from './ui';

const PROOF_STATUS = {
  valid: { word: 'Verified', text: 'checked against the verification key on chain', tone: 'text-alive', icon: 'check' },
  invalid: { word: 'Failed', text: 'does not verify against the verification key on chain', tone: 'text-dead', icon: 'cross' },
  missing: { word: 'No proof', text: 'it says it is proved, but carries no proof', tone: 'text-dead', icon: 'cross' },
  'stale-key': { word: 'Not checked', text: 'accepted in a block with the key of that time; the key on chain has changed since', tone: 'text-unsure', icon: 'warning' },
  'no-verification-key': { word: 'Not checked', text: 'the account has no verification key on chain yet', tone: 'text-unsure', icon: 'warning' },
} as const;
const item = 'flex flex-col gap-0.5 border-t border-rule py-3';
const List = ({ title, children }: { title: string; children: ReactNode }) => <div><h3 className="pb-2 label">{title}</h3><ul className="border-b border-rule">{children}</ul></div>;

/** What we checked, what we changed on our copy, and what we do not know. Closed, but its counts always show. */
export function TransparencyPanel({ result, run }: { result: SimulationResult; run: Run }) {
  const [copied, setCopied] = useState(false);
  const json = JSON.stringify(result, null, 2);
  const failed = result.preflight.filter((p) => !p.passed).length;
  const proofsBad = result.proofs.filter((p) => p.result === 'invalid' || p.result === 'missing').length;
  const proofsOpen = result.proofs.filter((p) => p.result === 'no-verification-key' || p.result === 'stale-key').length;
  const proofCount = result.proofs.length === 0 ? [] : [plural(result.proofs.length, 'proof') + (proofsBad ? `, ${proofsBad} failed` : proofsOpen ? `, ${proofsOpen} not checked` : ' verified')];
  const counts = [plural(result.preflight.length, 'check') + (failed ? `, ${failed} failed` : ' passed'), ...proofCount, `${plural(result.normalizations.length, 'change')} on our copy`, plural(result.assumptions.length, 'assumption'), ...(result.limitations.length ? [plural(result.limitations.length, 'limitation')] : [])];
  function download() {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: 'premortem-result.json' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
  return (
    <section className="lane">
      <Pulse run={run} />
      <div className="min-w-0 border-t border-rule pb-16">
        <details className="group">
          <summary className="flex items-center justify-between gap-4 py-6">
            <span className="flex flex-col gap-1"><span className="title-3">How we got this result</span><span className="text-pretty text-mute">{counts.join(', ')}</span></span>
            <Icon name="open" className="size-5 transition-transform duration-200 group-open:rotate-180" />
          </summary>
          <div className="flex flex-col gap-9 pt-2 pb-10">
            {result.limitations.length > 0 && <List title="Limitations">{result.limitations.map((l) => <li key={l} className={`${item} text-unsure`}>{l}</li>)}</List>}
            <List title="Checked before the ledger ran">
              {result.preflight.map((p, i) => (
                <li key={i} className={`${item} flex-row flex-wrap items-center justify-between gap-x-4`}>
                  <span><code className="code">{p.kind}</code> <span className="text-mute">of {refLabel(p.accountUpdate).toLowerCase()}{p.passed ? '' : `: expected ${p.expected}, found ${p.actual}`}</span></span>
                  <span className={`flex items-center gap-1.5 label ${p.passed ? 'text-alive' : 'text-dead'}`}><Icon name={p.passed ? 'check' : 'cross'} />{p.passed ? 'Passed' : 'Failed'}</span>
                </li>
              ))}
            </List>
            {result.proofs.length > 0 && (
              <List title="Proofs">
                {result.proofs.map((p) => {
                  const s = PROOF_STATUS[p.result];
                  return (
                    <li key={p.accountUpdate} className={`${item} flex-row flex-wrap items-center justify-between gap-x-4`}>
                      <span><code className="code">proof</code> <span className="text-mute">of {refLabel(p.accountUpdate).toLowerCase()}: {s.text}</span></span>
                      <span className={`flex items-center gap-1.5 label ${s.tone}`}><Icon name={s.icon} />{s.word}</span>
                    </li>
                  );
                })}
              </List>
            )}
            <List title="Changed on our copy of the ledger">
              {result.normalizations.map((n, i) => (
                <li key={i} className={item}>
                  <span className="text-pretty">{n.description}</span>
                  {(n.before || n.after) && <code className="code">{n.before ?? 'nothing'} → {n.after ?? 'nothing'}</code>}
                  <span className="text-mute">{n.checkedIn === 'pre-flight' ? 'We checked the real value first.' : 'Not checked.'}</span>
                </li>
              ))}
            </List>
            <List title="What we assume">{result.assumptions.map((a) => <li key={a} className={item}>{a}</li>)}</List>
          </div>
        </details>
        <details className="group border-y border-rule">
          <summary className="flex min-h-14 items-center justify-between gap-4 title-3">Raw result<Icon name="open" className="size-5 transition-transform duration-200 group-open:rotate-180" /></summary>
          <div className="flex flex-col gap-3 pb-6">
            <div className="flex gap-2.5">
              <button type="button" className={btn} onClick={() => navigator.clipboard?.writeText(json).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1400); }, () => {})}>{copied ? 'Copied' : 'Copy'}</button>
              <button type="button" className={btn} onClick={download}>Download</button>
            </div>
            <pre tabIndex={0} aria-label="Raw result" className="max-h-[480px] overflow-auto rounded-panel bg-panel p-5 code">{json}</pre>
          </div>
        </details>
      </div>
    </section>
  );
}
