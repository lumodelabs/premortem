'use client';
import type { SimulationResult } from '@lumode/premortem-core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { EXAMPLES } from '../lib/examples.generated';
import { txDetails } from '../lib/account-update';
import { looksLikeHash } from '../lib/hash';
import { type Network, networkReady } from '../lib/network';
import { snippetFor } from '../lib/snippet';
import type { Snippet, TxDetails } from '../lib/types';
import { Premortem, type ViewState } from './Premortem';
import { validateTx } from './TxInput';

type Phase =
  | { kind: 'input'; /** what the server said about this input */ problem?: string }
  | { kind: 'running'; stage: 0 | 1 | 2 }
  | { kind: 'result'; result: SimulationResult; details: TxDetails; snippets: Record<number, Snippet>; runId: number }
  | { kind: 'network-error'; endpoint: string; message: string }
  | { kind: 'unexpected-error'; message: string };

type WireEvent = { type: string; stage?: 'fetch' | 'mirror' | 'apply'; result?: SimulationResult; /** the transaction JSON, when the server loaded it by hash */ tx?: string; kind?: string; message?: string; endpoints?: string[] };
const STAGE = { fetch: 0, mirror: 1, apply: 2 } as const;
/** Only these three load: they were made for the demo chain. */
const EXAMPLE_IDS = ['succeed', 'stale', 'permission'];

/** Everything the server can answer that is not a result. A network failure and our own crashes get their screens. Anything about the input (not found, refused, too large, busy) goes back under the input, in its own words. */
function errorPhase(e: { kind?: string; message?: string; endpoints?: string[] }): Phase {
  const message = e.message ?? 'Unknown error';
  if (e.kind === 'network') return { kind: 'network-error', endpoint: e.endpoints?.join(', ') ?? 'the network', message };
  if (e.kind === 'internal') return { kind: 'unexpected-error', message };
  return { kind: 'input', problem: message };
}

export function App() {
  const [theme, setThemeState] = useState<'light' | 'dark'>('light');
  const [tx, setTx] = useState('');
  const [network, setNetwork] = useState<Network>({ kind: 'mainnet' });
  const [phase, setPhase] = useState<Phase>({ kind: 'input' });
  /** The request that is allowed to change the screen. Cancel, or a newer run, replaces it. */
  const active = useRef<AbortController | null>(null);
  const runCount = useRef(0);

  useEffect(() => {
    const t = document.documentElement.dataset.theme;
    if (t === 'light' || t === 'dark') setThemeState(t);
  }, []);
  const setTheme = useCallback((t: 'light' | 'dark') => {
    setThemeState(t);
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem('premortem-theme', t); } catch { /* private mode */ }
  }, []);

  // A new screen starts at the top.
  useEffect(() => { window.scrollTo(0, 0); }, [phase.kind]);

  const stop = useCallback(() => { active.current?.abort(); active.current = null; }, []);
  const edit = useCallback(() => { stop(); setPhase({ kind: 'input' }); }, [stop]);
  const newSimulation = useCallback(() => {
    stop();
    setTx('');
    setNetwork((n) => (n.kind === 'demo' ? { kind: 'mainnet' } : n));
    setPhase({ kind: 'input' });
  }, [stop]);

  const simulate = useCallback(async () => {
    const kind = validateTx(tx).state;
    if ((kind !== 'valid' && kind !== 'hash') || !networkReady(network)) return;
    stop();
    const ctl = new AbortController();
    active.current = ctl;
    const sent = tx;
    const wire = network.kind === 'custom' ? { kind: 'custom', url: network.url.trim() } : network;
    const mine = () => active.current === ctl && !ctl.signal.aborted;
    setPhase({ kind: 'running', stage: 0 });
    let finished = false;
    const onEvent = (ev: WireEvent) => {
      if (!mine()) return;
      if (ev.type === 'stage' && ev.stage) setPhase({ kind: 'running', stage: STAGE[ev.stage] });
      else if (ev.type === 'result' && ev.result) {
        finished = true;
        let parsed: any = null;
        try { parsed = JSON.parse(ev.tx ?? sent); } catch { /* validated above */ }
        const snippets: Record<number, Snippet> = {};
        ev.result.failures.forEach((f, i) => { const s = snippetFor(f, parsed); if (s) snippets[i] = s; });
        setPhase({ kind: 'result', result: ev.result, details: txDetails(parsed), snippets, runId: ++runCount.current });
      } else if (ev.type === 'error') {
        finished = true;
        setPhase(errorPhase(ev));
      }
    };
    try {
      const res = await fetch('/api/simulate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(kind === 'hash' ? { hash: sent.trim(), network: wire } : { tx: sent, network: wire }), signal: ctl.signal });
      if (!res.body) throw new Error(`HTTP ${res.status}`);
      if (!res.ok) { onEvent(await res.json().catch(() => ({ type: 'error', kind: 'internal', message: `HTTP ${res.status}` }))); return; }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const { value, done } = await reader.read();
        buf += dec.decode(value ?? new Uint8Array(), { stream: !done });
        let nl: number;
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (line) onEvent(JSON.parse(line));
        }
        if (done) break;
      }
      if (!finished && mine()) setPhase({ kind: 'unexpected-error', message: 'The response ended before a result arrived.' });
    } catch (e) {
      if (!mine()) return;
      setPhase({ kind: 'unexpected-error', message: `Could not reach the premortem server: ${(e as Error).message}` });
    }
  }, [tx, network, stop]);

  // N starts a new simulation (not while typing, and ⌘/Ctrl+N stays the browser's). Esc is handled by <Premortem>.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
      const plain = !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat;
      if (plain && !typing && e.key.toLowerCase() === 'n') { e.preventDefault(); newSimulation(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [newSimulation]);

  const examples = EXAMPLES.filter((x) => EXAMPLE_IDS.includes(x.id)).map((x) => ({
    label: x.label,
    load: () => { stop(); setTx(x.tx); setNetwork({ kind: 'demo' }); setPhase({ kind: 'input' }); },
  }));

  const view: ViewState = phase.kind === 'result' ? { kind: 'result', result: phase.result, details: phase.details, snippets: phase.snippets } : phase.kind === 'input' ? { kind: 'input' } : phase;
  return (
    <Premortem key={phase.kind === 'result' ? `result-${phase.runId}` : phase.kind} view={view} tx={tx} problem={phase.kind === 'input' ? phase.problem : undefined} onTxChange={(v) => {
        setTx(v);
        // the demo chain has no transaction hashes
        if (network.kind === 'demo' && looksLikeHash(v)) setNetwork({ kind: 'mainnet' });
        if (phase.kind !== 'input' || phase.problem) setPhase({ kind: 'input' });
      }}
      examples={examples} network={network} onNetworkChange={(n) => { setNetwork(n); if (phase.kind === 'input' && phase.problem) setPhase({ kind: 'input' }); }} theme={theme} onThemeChange={setTheme}
      onSimulate={simulate} onCancel={edit} onNew={newSimulation} onEdit={edit} />
  );
}
