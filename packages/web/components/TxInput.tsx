'use client';
import { type ReactNode, useState } from 'react';
import { looksLikeHash } from '../lib/hash';
import { Icon } from './Icon';

export type TxValidation =
  | { state: 'empty' }
  | { state: 'valid'; accountUpdates: number }
  | { state: 'hash' }
  | { state: 'invalid-json'; message: string }
  | { state: 'not-zkapp'; missing: string[] };

export function validateTx(text: string): TxValidation {
  if (!text.trim()) return { state: 'empty' };
  if (looksLikeHash(text)) return { state: 'hash' };
  try {
    const j: unknown = JSON.parse(text);
    const o = (typeof j === 'object' && j ? j : {}) as Record<string, unknown>;
    const missing: string[] = [];
    if (!o.feePayer) missing.push('feePayer');
    if (!Array.isArray(o.accountUpdates)) missing.push('accountUpdates');
    return missing.length ? { state: 'not-zkapp', missing } : { state: 'valid', accountUpdates: (o.accountUpdates as unknown[]).length };
  } catch (e) {
    return { state: 'invalid-json', message: e instanceof Error ? e.message : String(e) };
  }
}

function Message({ v }: { v: TxValidation }) {
  if (v.state === 'empty') return <span className="text-mute">Get it with <code className="code text-ink">console.log(tx.toJSON())</code></span>;
  if (v.state === 'hash') return <span className="flex gap-2"><Icon name="check" className="mt-[3px] size-[18px] text-alive" />Transaction hash. It will be looked up on the selected network: the pending pool first, then the blocks the node still holds, about 14 hours.</span>;
  if (v.state === 'valid') return <span className="flex gap-2"><Icon name="check" className="mt-[3px] size-[18px] text-alive" />Valid. A fee payer and {v.accountUpdates} account {v.accountUpdates === 1 ? 'update' : 'updates'}.</span>;
  return (
    <span className="flex gap-2 text-dead"><Icon name="cross" className="mt-[3px] size-[18px]" />
      <span className="min-w-0 [overflow-wrap:anywhere]">
        {v.state === 'invalid-json' ? `This is not valid JSON. ${v.message}` : `This is JSON, but not a zkApp transaction. It has no ${v.missing.join(' and no ')}. Paste the output of tx.toJSON().`}
      </span>
    </span>
  );
}

type Props = { value: string; onChange?: (v: string) => void; /** What the server said about this input (not found, refused): shown in place of the check, in the same place. */ problem?: string; /** While a simulation runs: readable, not editable. */ locked?: boolean; /** Next to the label. */ aside?: ReactNode };

export function TxInput({ value, onChange, locked, aside, problem }: Props) {
  const [over, setOver] = useState(false);
  const v = validateTx(value);
  const bad = v.state === 'invalid-json' || v.state === 'not-zkapp' || !!problem;
  return (
    <div className="flex flex-col gap-2" onDragOver={(e) => { e.preventDefault(); setOver(!locked); }} onDragLeave={() => setOver(false)}
      onDrop={async (e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f && !locked) onChange?.(await f.text()); }}>
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-5"><label htmlFor="tx-json" className="label">Transaction JSON</label>{aside}</div>
      <textarea id="tx-json" value={value} readOnly={locked} spellCheck={false} onChange={(e) => onChange?.(e.target.value)} aria-invalid={bad} aria-describedby={locked ? undefined : 'tx-status'}
        placeholder="Paste what tx.toJSON() gives you, drop a .json file, or paste a transaction hash"
        className={`block w-full resize-y rounded-panel border-2 bg-panel px-[22px] py-5 code transition-colors duration-150 placeholder:text-mute ${locked ? 'h-48 text-mute' : 'h-[340px]'} ${bad ? 'border-dead' : over ? 'border-ink' : 'border-transparent hover:border-rule'}`} />
      {!locked && <p id="tx-status" role="status">{problem ? <span className="flex gap-2 text-dead"><Icon name="cross" className="mt-[3px] size-[18px]" /><span className="min-w-0 [overflow-wrap:anywhere]">{problem}</span></span> : <Message v={v} />}</p>}
    </div>
  );
}
