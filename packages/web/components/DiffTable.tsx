import type { DiffEntry, SimulationResult } from '../lib/types';
import { formatNanomina, isMina, plural, tokenLabel } from '../lib/format';
import { Icon } from './Icon';
import { KeyChip } from './KeyChip';
import { Pulse } from './Pulse';
import { link } from './ui';

const limit = 8;
const value = (field: string, v: string | undefined) => (v === undefined ? 'nothing' : field === 'balance' ? formatNanomina(v) : v);

export function Rows({ changes }: { changes: DiffEntry['changes'] }) {
  const cell = 'min-w-0 text-left font-normal [overflow-wrap:anywhere]';
  return (
    <table role="table" className="block w-full">
      <thead role="rowgroup" className="sr-only"><tr role="row"><th role="columnheader">Field</th><th role="columnheader">Now</th><th role="columnheader">After</th></tr></thead>
      <tbody role="rowgroup" className="block">
        {changes.map((c) => (
          <tr key={c.field} role="row" className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-4 border-t border-rule py-2.5 code wide:grid-cols-3">
            <th role="rowheader" scope="row" className={`${cell} col-span-2 wide:col-span-1`}>{c.field}</th>
            <td role="cell" className={`${cell} text-mute`}>{value(c.field, c.before)}</td>
            <td role="cell" className={`${cell} font-semibold`}><span aria-hidden className="mr-2 font-normal text-mute">→</span>{value(c.field, c.after)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function AccountDiff({ entry, at }: { entry: DiffEntry; at: number }) {
  const changes = entry.changes.filter((c) => !c.field.endsWith('.txnVersion'));
  const versions = entry.changes.length - changes.length;
  const rest = changes.slice(limit);
  return (
    <li className="lane">
      <Pulse beat="solid" at={at} />
      <div className="min-w-0 border-t border-rule pt-5 pb-9">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-3 [&_code]:text-[17px] [&_code]:font-semibold">
          <KeyChip publicKey={entry.publicKey} />
          {entry.created && <span className="rounded-full border-[1.5px] border-edge px-3 label">Created</span>}
          {!isMina(entry.tokenId) && <span className="code text-unsure">{tokenLabel(entry.tokenId)}</span>}
        </div>
        <Rows changes={changes.slice(0, limit)} />
        {rest.length > 0 && <details className="group border-t border-rule"><summary className={link}>Show {rest.length} more<Icon name="open" className="size-[18px] transition-transform duration-200 group-open:rotate-180" /></summary><Rows changes={rest} /></details>}
        {versions > 0 && <p className="border-t border-rule pt-2.5 text-mute">{plural(versions, 'internal version field')} also {versions === 1 ? 'changes' : 'change'}.</p>}
      </div>
    </li>
  );
}

/** What the chain would look like after. One beat per account. */
export function DiffTable({ diff, from = 1 }: { diff: SimulationResult['diff']; from?: number }) {
  return (
    <section>
      <div className="lane"><Pulse at={from} /><h2 className="pt-2 pb-5 title-2">What would change</h2></div>
      <ol>{diff.map((d, i) => <AccountDiff key={`${d.publicKey}:${d.tokenId}`} entry={d} at={Math.min(from + i, 7)} />)}</ol>
    </section>
  );
}
