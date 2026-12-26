'use client';
import { verificationNote } from '../lib/verification';
import { type CSSProperties, type ReactNode, useEffect, useState } from 'react';
import type { AccountUpdateRef, SimulationResult, Snippet, TxDetails } from '../lib/types';
import { formatNanomina, goToStep, isMina, plural, refLabel, tokenLabel } from '../lib/format';
import type { Run } from '../lib/pulse';
import type { Step } from './AccountUpdateRow';
import { AccountUpdateTree } from './AccountUpdateTree';
import { DiffTable } from './DiffTable';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { FailureCard } from './FailureCard';
import { Icon } from './Icon';
import { KeyChip } from './KeyChip';
import { Wordmark } from './Logo';
import { type Network, networkName, networkReady } from '../lib/network';
import { NetworkSelect } from './NetworkSelect';
import { Pulse } from './Pulse';
import { StageProgress } from './StageProgress';
import { type DetailRow, StepDetails } from './StepDetails';
import { TransparencyPanel } from './TransparencyPanel';
import { TxInput, validateTx } from './TxInput';
import { VerdictBanner } from './VerdictBanner';
import { btn, btnGo, inline } from './ui';

export type ViewState =
  | { kind: 'input' }
  | { kind: 'running'; stage: 0 | 1 | 2 }
  | { kind: 'network-error'; endpoint: string; message: string }
  | { kind: 'unexpected-error'; message: string }
  | { kind: 'result'; result: SimulationResult; details?: TxDetails; /** The line in the tx JSON, by failure index. */ snippets?: Record<number, Snippet> };

type Props = {
  view: ViewState;
  tx: string;
  /** What the server said about the input, shown under it. */
  problem?: string;
  onTxChange: (v: string) => void;
  examples: { label: string; load: () => void }[];
  network: Network;
  onNetworkChange: (n: Network) => void;
  theme: 'light' | 'dark';
  onThemeChange: (t: 'light' | 'dark') => void;
  onSimulate: () => void;
  onCancel: () => void;
  onNew: () => void;
  onEdit: () => void;
};

export function Premortem(p: Props) {
  const { view, onSimulate, onCancel } = p;
  const [copied, setCopied] = useState(false);
  const net = networkName(p.network);
  const running = view.kind === 'running';
  const input = validateTx(p.tx).state;
  const canRun = (input === 'valid' || input === 'hash') && networkReady(p.network) && !running;

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && canRun) { e.preventDefault(); onSimulate(); }
      else if (e.key === 'Escape' && running) onCancel();
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [canRun, running, onSimulate, onCancel]);

  const b = (text: string, onClick: () => void, go?: boolean) => <button type="button" className={go ? btnGo : btn} onClick={onClick}>{text}</button>;
  const actions: Record<ViewState['kind'], ReactNode> = {
    input: null,
    running: b('Cancel', onCancel),
    result: <>{b('Edit', p.onEdit)}{b('Simulate again', onSimulate, true)}</>,
    'network-error': <>{b('Use another network', p.onEdit)}{b('Try again', onSimulate, true)}</>,
    'unexpected-error': <>{b('Edit', p.onEdit)}{b('Try again', onSimulate, true)}</>,
  };
  const act = actions[view.kind];
  const dark = p.theme === 'dark';

  return (
    <div className="flex min-h-screen flex-col bg-page text-ink">
      <header className="flex min-h-19 items-center justify-between gap-4 px-4 py-3 wide:px-10">
        <div className="flex items-end gap-3.5">
          <button type="button" onClick={p.onNew} aria-label="premortem, start again" className="flex min-h-11 origin-left items-center transition-transform duration-150 motion-safe:active:scale-95"><Wordmark /></button>
          <a href="https://lumode.io" className="hidden pb-3 leading-none text-mute underline decoration-transparent decoration-[1.5px] underline-offset-4 transition-[color,text-decoration-color] duration-200 ease-out hover:text-ink hover:decoration-ink active:opacity-60 wide:block">by Lumode</a>
        </div>
        <div className="flex items-center gap-2.5">
          {act && <div className="hidden gap-2.5 wide:flex">{act}</div>}
          <button type="button" data-theme-toggle onClick={() => p.onThemeChange(dark ? 'light' : 'dark')} aria-label={dark ? 'Use the light theme' : 'Use the dark theme'} className="group grid size-11 place-items-center rounded-full transition-[background-color,transform] duration-150 hover:bg-panel active:bg-rule motion-safe:active:scale-90"><Icon name={dark ? 'sun' : 'moon'} className="size-5 transition-transform duration-300 group-hover:rotate-[20deg]" /></button>
        </div>
      </header>

      <main className="column flex flex-1 flex-col">
        {view.kind === 'input' && <InputScreen {...p} canRun={canRun} />}
        {view.kind === 'running' && (<>
          <VerdictBanner title={`Simulating on ${net}`} actions={act}><p className="text-mute">It runs on our copy of the chain. Nothing is sent.</p></VerdictBanner>
          <StageProgress current={view.stage} />
          <div className="lane flex-1"><Pulse run="faint" /><div className="min-w-0 border-t border-rule pt-3 pb-16"><TxInput value={p.tx} locked aside={<span className="text-mute">Locked while it runs</span>} /></div></div>
        </>)}
        {view.kind === 'network-error' && <ErrorState kind="network" network={net} endpoint={view.endpoint} message={view.message} actions={act} />}
        {view.kind === 'unexpected-error' && <ErrorState kind="unexpected" message={view.message} actions={act}
          onCopy={<button type="button" className={`${inline} mt-2 text-[16px]`} onClick={() => navigator.clipboard?.writeText(view.message).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1400); }, () => {})}>{copied ? 'Copied' : 'Copy details'}</button>} />}
        {(view.kind === 'network-error' || view.kind === 'unexpected-error') && <div className="lane flex-1"><Pulse run="faint" /></div>}
        {view.kind === 'result' && <ResultScreen {...view} network={net} actions={act} />}
      </main>

      <footer className="column">
        <div className="flex flex-col gap-1 border-t border-rule py-7 text-mute wide:flex-row wide:justify-between">
          {view.kind !== 'input' && <p>Your transaction is processed in memory and is not stored.</p>}
          <p>premortem by <a href="https://lumode.io" className={`${inline} text-ink`}>Lumode</a></p>
        </div>
      </footer>
    </div>
  );
}

function InputScreen(p: Props & { canRun: boolean }) {
  const check = validateTx(p.tx);
  // The steps it found are already on the line, dotted: the beats it would have.
  const found = check.state === 'valid' ? Math.min(check.accountUpdates + 1, 4) : 0;
  return (<>
    <EmptyState />
    <div className="lane flex-1">
      <div aria-hidden className="grid" style={{ gridTemplateRows: `repeat(${found}, 124px) 1fr`, '--beat': '124px' } as CSSProperties}>
        {Array.from({ length: found }, (_, i) => <Pulse key={i} beat="faint" at={i} />)}
        <Pulse run="faint" />
      </div>
      <div className="flex min-w-0 flex-col gap-4 pb-16">
        <TxInput value={p.tx} onChange={p.onTxChange} problem={p.problem} aside={
          <span className="flex flex-wrap items-center gap-x-3 text-mute wide:gap-x-4">Try:{p.examples.map((x) => <button key={x.label} type="button" data-example={x.label} className={`inline-flex min-h-8 items-center text-ink wide:min-h-11 ${inline}`} onClick={x.load}>{x.label}</button>)}</span>
        } />
        <div className="flex flex-col gap-5 wide:flex-row wide:items-start wide:justify-between">
          <NetworkSelect value={p.network} onChange={p.onNetworkChange} />
          <button type="button" className={`${btnGo} min-h-13 px-7`} disabled={!p.canRun} onClick={p.onSimulate} aria-describedby={p.canRun ? undefined : 'tx-status'} aria-keyshortcuts="Meta+Enter Control+Enter">Simulate<kbd className="hidden font-sans font-normal opacity-70 wide:inline">⌘ Enter</kbd></button>
        </div>
        <p className="text-mute">Your transaction is processed in memory and is not stored.</p>
      </div>
    </div>
  </>);
}

function ResultScreen({ result: r, details = {}, snippets = {}, network, actions }: Extract<ViewState, { kind: 'result' }> & { network: string; actions: ReactNode }) {
  const failureAt = (ref: AccountUpdateRef) => r.failures.findIndex((f) => f.accountUpdate === ref);
  const steps: Step[] = [
    { ref: 'fee-payer', publicKey: r.feePayer.publicKey, amount: `${formatNanomina(r.feePayer.fee)} fee`, authorization: 'signature', depth: 0, status: r.status === 'unsupported' ? 'not-run' : failureAt('fee-payer') >= 0 ? 'failed' : 'ok' },
    ...r.accountUpdates.map((u): Step => ({
      ref: u.index, publicKey: u.publicKey, tokenId: u.tokenId, amount: u.balanceChange, authorization: u.authorization, status: u.status, depth: details[u.index]?.callDepth ?? 0,
      cause: u.status === 'cancelled' ? r.failures.find((f) => f.cancelledAccountUpdates.includes(u.index))?.accountUpdate : undefined,
    })),
  ];
  function detailsFor(ref: AccountUpdateRef) {
    const u = r.accountUpdates.find((x) => x.index === ref);
    const rows: DetailRow[] = u ? [
      { label: 'Account', value: <KeyChip publicKey={u.publicKey} /> },
      ...(isMina(u.tokenId) ? [] : [{ label: 'Token', value: tokenLabel(u.tokenId), code: true }]),
      { label: 'Balance change', value: u.balanceChange, code: true },
      { label: 'Authorized with', value: u.authorization, code: true },
      ...(details[u.index]?.fields ?? []).map((f) => ({ ...f, code: true })),
    ] : [
      { label: 'Account', value: <KeyChip publicKey={r.feePayer.publicKey} /> },
      { label: 'Fee', value: formatNanomina(r.feePayer.fee), code: true },
      { label: 'Nonce', value: r.feePayer.nonce, code: true },
    ];
    return <StepDetails rows={rows} />;
  }

  const n = r.failures.length;
  const first = r.failures[0];
  const m = r.meta;
  const how = r.transaction ? `, found by its hash, ${r.transaction.where === 'pool' ? 'still in the pending pool' : 'already in a block'}` : '';
  const where = `${network}${how}, block ${m.blockchainLength}, slot ${m.globalSlotSinceGenesis}, ${m.durationMs} ms.`;
  // A transaction that is already in a block is replayed against today's state. Say so next to the answer, not only in the panel.
  const replay = r.transaction?.where === 'block' && r.limitations[0] ? <p className="flex max-w-[680px] gap-2 text-pretty font-semibold text-unsure"><Icon name="warning" className="mt-[3px] size-[18px]" />{r.limitations[0]}</p> : null;
  const end: Run = r.status === 'failed' ? 'flat' : r.status === 'success' ? 'solid' : 'faint';
  const tree = <AccountUpdateTree steps={steps} detailsFor={detailsFor} from={r.status === 'success' ? 3 : 1}
    failureFor={(ref, all) => { const i = failureAt(ref); const f = r.failures[i]; return !f ? all : <FailureCard failure={f} network={network} snippet={snippets[i]} details={all} />; }} />;

  return (<>
    {r.status === 'failed' && <VerdictBanner title={first && n === 1 ? `Dies at ${first.accountUpdate === 'fee-payer' ? 'the fee payer' : refLabel(first.accountUpdate).toLowerCase()}` : `Dies in ${n} places`} meta={`${where} ${verificationNote(r.proofs)}`} actions={actions}>
      {replay}
      {n > 1 && <ul className="flex flex-wrap gap-x-5 gap-y-1.5 pb-1">{r.failures.map((f, i) => <li key={i}><button type="button" data-go={f.accountUpdate} className={inline} onClick={() => goToStep(f.accountUpdate)}>{f.title}</button></li>)}</ul>}
    </VerdictBanner>}
    {r.status === 'success' && (
      <VerdictBanner title="It would survive" meta={where} actions={actions}>
        <p className="flex gap-2 font-semibold text-unsure"><Icon name="warning" className="mt-[3px] size-[18px]" />{verificationNote(r.proofs)}</p>
        {replay}
      </VerdictBanner>
    )}
    {r.status === 'unsupported' && (
      <VerdictBanner title="No verdict" meta={where} actions={actions} run="faint">
        <p className="flex gap-2 title-3 text-unsure"><Icon name="warning" className="mt-1 size-[18px]" />This is not a success.</p>
        <ul className="max-w-[680px] pb-2">{r.limitations.map((l) => <li key={l} className="title-3 font-normal text-pretty">{l}</li>)}</ul>
      </VerdictBanner>
    )}
    {r.status === 'success' && <DiffTable diff={r.diff} />}
    {r.status === 'success' && <div className="lane"><Pulse /><h2 className="border-t border-rule pt-7 pb-5 title-2">{plural(steps.length, 'step')}, all passed</h2></div>}
    {tree}
    <TransparencyPanel result={r} run={end} />
    <div className="lane flex-1"><Pulse run={end} /></div>
  </>);
}
