'use client';
// Development preview of every screen on fixture data: /preview?state=<name>&theme=light|dark. Not part of the production build.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Premortem, type ViewState } from '../../components/Premortem';
import type { Network } from '../../lib/network';
import * as fx from './fixtures';

const views = {
  empty: { kind: 'input' },
  ready: { kind: 'input' },
  invalid: { kind: 'input' },
  running: { kind: 'running', stage: 1 },
  failed: { kind: 'result', result: fx.failed, details: fx.failedDetails, snippets: fx.failedSnippets },
  'failed-multi': { kind: 'result', result: fx.failedMulti, details: fx.failedMultiDetails, snippets: { 1: fx.failedSnippets[0]! } },
  'failed-permission': { kind: 'result', result: fx.failedPermission, details: fx.failedPermissionDetails },
  'failed-proof': { kind: 'result', result: fx.failedProof, details: fx.failedProofDetails },
  'failed-long': { kind: 'result', result: fx.failedLong, details: fx.failedLongDetails },
  success: { kind: 'result', result: fx.success, details: fx.successDetails },
  'no-verdict': { kind: 'result', result: fx.unsupported, details: fx.unsupportedDetails },
  'network-error': { kind: 'network-error', endpoint: 'https://api.minascan.io/node/mainnet/v1/graphql', message: 'fetch failed: connection timed out after 10 s' },
  'unexpected-error': { kind: 'unexpected-error', message: "TypeError: Cannot read properties of undefined (reading 'zkappState') at mirrorAccount" },
} satisfies Record<string, ViewState>;

type Name = keyof typeof views;
const txFor = (n: Name) => (n === 'empty' ? '' : n === 'invalid' ? fx.wrongTx : fx.exampleTx);
const examples: [string, Name][] = [['Would succeed', 'success'], ['Stale app state', 'failed'], ['Not enough permission', 'failed-permission']];

export function Preview() {
  const [name, setName] = useState<Name | null>(null);
  const [stage, setStage] = useState<0 | 1 | 2>(1);
  const [tx, setTx] = useState('');
  const [answer, setAnswer] = useState<Name>('failed');
  const [network, setNetwork] = useState<Network>({ kind: 'mainnet' });
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const s = q.get('state');
    const initial: Name = s && s in views ? (s as Name) : 'empty';
    setName(initial);
    setTx(txFor(initial));
    let saved: string | null = null;
    try { saved = localStorage.getItem('premortem-theme'); } catch {}
    const t = q.get('theme') ?? saved;
    if (t === 'dark' || t === 'light') setTheme(t);
    return () => timers.current.forEach(clearTimeout);
  }, []);

  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);

  const changeTheme = useCallback((t: 'light' | 'dark') => {
    setTheme(t);
    try { localStorage.setItem('premortem-theme', t); } catch {}
  }, []);
  const show = useCallback((n: Name) => { timers.current.forEach(clearTimeout); setName(n); window.scrollTo(0, 0); }, []);
  const simulate = useCallback(() => {
    show('running');
    setStage(0);
    timers.current = [setTimeout(() => setStage(1), 700), setTimeout(() => setStage(2), 1400), setTimeout(() => show(answer), 2100)];
  }, [answer, show]);
  const edit = useCallback(() => show('ready'), [show]);
  const reset = useCallback(() => { show('empty'); setTx(''); }, [show]);

  if (!name) return null;
  const view: ViewState = name === 'running' ? { kind: 'running', stage } : views[name];
  return (
    <Premortem key={view.kind === 'result' ? name : view.kind} view={view} tx={tx}
      onTxChange={(v) => { setTx(v); setName('ready'); }}
      examples={examples.map(([label, n]) => ({ label, load: () => { setTx(fx.exampleTx); setAnswer(n); setName('ready'); } }))}
      network={network} onNetworkChange={setNetwork} theme={theme} onThemeChange={changeTheme}
      onSimulate={simulate} onCancel={edit} onNew={reset} onEdit={edit} />
  );
}
