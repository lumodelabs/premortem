'use client';
import Link from 'next/link';
import { type ReactNode, useEffect, useRef } from 'react';
import { exampleAccountKey, exampleFailure, otherFailures } from '../lib/landing-data';
import { startMotion } from '../lib/motion';
import type { Beat, Run } from '../lib/pulse';
import { useTheme } from '../lib/theme';
import type { DiffEntry } from '../lib/types';
import { Rows } from './DiffTable';
import { ExpectedActual } from './ExpectedActual';
import { Icon } from './Icon';
import { KeyChip } from './KeyChip';
import { Wordmark } from './Logo';
import { Pulse } from './Pulse';
import { StatusChip } from './StatusChip';
import { btn, btnGo, inline, link } from './ui';

const big = 'min-h-13 px-7';
const open = (extra = '') => <Link href="/app" className={`${btnGo} ${extra}`}>Open the app</Link>;

/** The front page. Two lines: one runs across and shows what premortem does, one runs down and explains it. */
export function Landing() {
  const root = useRef<HTMLDivElement>(null);
  const [theme, setTheme] = useTheme();
  const dark = theme === 'dark';
  useEffect(() => (root.current ? startMotion(root.current) : undefined), []);
  return (
    <div ref={root} className="overflow-x-clip bg-page text-ink">
      <header className="sticky top-0 z-10 flex min-h-19 items-center justify-between gap-4 bg-page px-4 py-3 wide:px-10">
        <div className="flex items-end gap-3.5">
          <Link href="/" aria-label="premortem, front page" className="flex min-h-11 items-center"><Wordmark /></Link>
          <a href="https://lumode.io" className="hidden pb-3 leading-none text-mute hover:text-ink wide:block">by Lumode</a>
        </div>
        <div className="flex items-center gap-1.5 wide:gap-2.5">
          {open('max-[359px]:hidden')}
          <button type="button" data-theme-toggle onClick={() => setTheme(dark ? 'light' : 'dark')} aria-label={dark ? 'Use the light theme' : 'Use the dark theme'} className="grid size-11 place-items-center rounded-full hover:bg-panel"><Icon name={dark ? 'sun' : 'moon'} className="size-5" /></button>
        </div>
      </header>
      <main>
        <Hero />
        <Story />
      </main>
      <footer className="column">
        <div className="flex flex-col gap-1 border-t border-rule py-7 text-mute wide:flex-row wide:justify-between">
          <p>Your transaction is processed in memory and is not stored.</p>
          <p>premortem by <a href="https://lumode.io" className={`${inline} text-ink`}>Lumode</a></p>
        </div>
      </footer>
    </div>
  );
}

function Hero() {
  const steps = [['Fee payer', 'ok'], ['Update #0', 'cancelled'], ['Update #1', 'failed']] as const;
  return (
    <section data-hero data-run="broken" data-phase="done" className="pt-10 pb-20 wide:pt-16 wide:pb-32">
      <div className="column">
        <h1 className="title-hero">Let it die here first.</h1>
        <p className="mt-5 max-w-[620px] lead text-mute wide:mt-6">premortem runs your Mina zkApp transaction against the real chain state. You see which update fails, and why, before you send it.</p>
        <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2">{open(big)}<a href="#how" className={link}>See how it works</a></div>
      </div>
      <div data-monitor aria-hidden className="monitor mt-5 wide:mt-7">
        <svg><g data-ink>{['1', '2', 'snap', 'flat', '3'].map((n) => <path key={n} data-line={n} />)}</g><circle data-dot r={6} style={{ visibility: 'hidden' }} /></svg>
      </div>
      <div className="column">
        <ol aria-label="Steps of the example" className="grid grid-cols-[1fr_1.2fr_1fr] gap-x-2 wide:grid-cols-3">
          {steps.map(([name, end]) => (
            <li key={name} data-step data-status={end} className="flex flex-col">
              <span className="font-semibold wide:text-[19px]">{name}</span>
              <span data-when="waiting" className="label font-normal text-mute">Waiting</span>
              {(['ok', 'cancelled', 'failed'] as const).map((s) => <span key={s} data-when={s}><StatusChip status={s} /></span>)}
            </li>
          ))}
        </ol>
        <div data-result tabIndex={-1} aria-live="polite" className="mt-9 grid outline-none">
          <Result show="running" title="Running it on a copy of mainnet" text="Nothing is sent." />
          <Result show="broken" title="Dies at update #1" text="In this example it expects appState[0] to be 11, but mainnet has 55."><button type="button" data-replay="fixed" className={btn}>Fix it and run again</button></Result>
          <Result show="fixed" title="It would survive" text="Signatures are not verified." unsure><button type="button" data-replay="broken" className={btn}>Break it again</button></Result>
        </div>
      </div>
    </section>
  );
}

function Result({ show, title, text, unsure, children }: { show: string; title: string; text: string; unsure?: boolean; children?: ReactNode }) {
  return (
    <div data-show={show} className="flex flex-col gap-4 wide:flex-row wide:items-center wide:justify-between">
      <div><p className="title-2">{title}</p><p className={`mt-1 ${unsure ? 'flex gap-2 font-semibold text-unsure' : 'text-mute'}`}>{unsure && <Icon name="warning" className="mt-[3px] size-[18px]" />}{text}</p></div>
      {children && <div className="flex-none">{children}</div>}
    </div>
  );
}

/** One stretch of the line and what it means. The heading sits level with its beat. */
function Part({ id, title, text, beat, run, children }: { id?: string; title: string; text: string; beat?: Beat; run?: Run; children?: ReactNode }) {
  return (
    <section id={id} data-section className="lane scroll-mt-24">
      <Pulse beat={beat} run={run} />
      <div className="min-w-0 pt-9 pb-24 wide:pt-7 wide:pb-36">
        <h2 className="title-1">{title}</h2>
        <p className="mt-4 max-w-[600px] lead text-mute">{text}</p>
        {children && <div data-excerpt className="mt-9">{children}</div>}
      </div>
    </section>
  );
}

const use = [
  { name: 'In your terminal', text: 'One command. The exit code tells your CI: 0 it would succeed, 1 it would fail, 2 no verdict.', lines: ['npx @lumode/premortem check tx.json --network devnet'] },
  { name: 'In your code', text: 'The same engine as a library. Ask it before you send.', lines: ['npm i @lumode/premortem-core', '', 'import { simulate } from \'@lumode/premortem-core\';', 'const result = await simulate(tx.toJSON(), { network: \'devnet\' });'] },
  { name: 'In your AI assistant', text: 'Add it to Claude Code or any MCP client, then ask “Why would this transaction fail on devnet?” It can simulate a transaction, load one by its hash and explain any failure code. It only reads, it never sends.', lines: ['claude mcp add premortem -- npx -y @lumode/premortem-mcp'] },
] as const;

const row = 'flex min-h-16 items-center justify-between gap-x-6 gap-y-0.5 border-t border-rule py-3.5';
const app: DiffEntry['changes'] = [{ field: 'appState[0]', before: '55', after: '99' }, { field: 'appState[1]', before: '0', after: '7' }];

function Story() {
  const f = exampleFailure;
  const others = otherFailures;
  return (
    <div data-spine className="column">
      <div className="relative">
        <span data-head aria-hidden className="head" />
        <Part id="how" beat="solid" title="Paste what you already have" text="Print your transaction and paste it, or drop the file. Pick mainnet, devnet or your own endpoint. No login and no wallet.">
          <pre tabIndex={0} aria-label="How to get the JSON" className="overflow-x-auto rounded-panel bg-panel px-5 py-5 code text-mute wide:px-6">{'const tx = await Mina.transaction(sender, async () => {\n  await zkapp.update();\n});\n'}<span className="font-semibold text-ink">console.log(tx.toJSON());</span></pre>
        </Part>
        <Part beat="solid" title="It runs on a copy of the chain" text="premortem fetches the accounts your transaction touches and the state of the network. Then the Mina ledger applies your transaction to that copy. It takes a few seconds, and nothing is sent.">
          <ul className="border-b border-rule">
            {['Fetching accounts and network state', 'Mirroring state', 'Applying transaction'].map((s) => <li key={s} className={row}><span className="title-3">{s}</span><span className="inline-flex items-center gap-1.5 label text-alive"><Icon name="check" />Done</span></li>)}
          </ul>
        </Part>
        <Part beat="faint" title="One bad update stops them all" text="A transaction passes as a whole or not at all. premortem keeps the update that broke it apart from the ones that only stopped with it, so you fix the right one.">
          <ul className="border-b border-rule">
            <li className={`${row} flex-wrap`}><span className="title-3">Update #0</span><StatusChip status="cancelled" /><span className="w-full text-mute">It did nothing wrong. It stopped because of update #1.</span></li>
            <li className={`${row} flex-wrap`}><span className="title-3">Update #1</span><StatusChip status="failed" /><span className="w-full text-mute">This is the one to fix.</span></li>
          </ul>
        </Part>
        <Part beat="broken" title="You get the reason, not a code" text="What your transaction expects, what the chain has, why that happens and what to do about it.">
          <div className="flex flex-col gap-7">
            <ExpectedActual failure={f} network="Mainnet" />
            <div className="grid gap-x-10 gap-y-6 wide:grid-cols-2">
              <div><h3 className="label">What to do</h3><p className="text-pretty">{f.explanation.fix}</p></div>
              <div><h3 className="label">Likely cause</h3><p className="text-pretty text-mute">{f.explanation.likelyCause}</p></div>
            </div>
            <div>
              <h3 className="pb-3 label">It also explains these</h3>
              <ul className="border-b border-rule">{others.map((o) => <li key={o.code} className="flex flex-col gap-x-6 border-t border-rule py-3 wide:flex-row wide:justify-between"><span>{o.title}</span><code className="code text-mute [overflow-wrap:anywhere]">{o.code}</code></li>)}</ul>
            </div>
          </div>
        </Part>
        <Part beat="solid" title="Fix it and run it again" text="When it passes, you see what would change in each account: balances, app state, nonce and permissions.">
          <div className="pb-3 [&_code]:text-[17px] [&_code]:font-semibold"><KeyChip publicKey={exampleAccountKey} plain /></div>
          <div className="border-b border-rule"><Rows changes={app} /></div>
        </Part>
        <Part id="use" beat="solid" title="Use it where you already work" text="The web app, the command line, your code and your AI assistant all run the same engine, on the same real chain state.">
          <ul className="border-b border-rule">
            {use.map(({ name, text, lines }) => (
              <li key={name} className="grid gap-x-10 gap-y-3 border-t border-rule py-5 wide:grid-cols-[240px_minmax(0,1fr)]">
                <h3 className="label">{name}</h3>
                <div className="flex min-w-0 flex-col gap-3">
                  <p className="text-pretty text-mute">{text}</p>
                  <pre tabIndex={0} aria-label={`${name}: command`} className="whitespace-pre-wrap rounded-panel bg-panel px-5 py-4 code text-ink [overflow-wrap:anywhere] wide:px-6">{lines.join('\n')}</pre>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-6 flex flex-wrap gap-x-6 gap-y-1">
            <a href="https://www.npmjs.com/package/@lumode/premortem" className={link}>On npm</a>
            <a href="https://github.com/lumodelabs/premortem" className={link}>On GitHub</a>
          </p>
        </Part>
        <Part beat="solid" run="faint" title="It says what it does not know" text="A wrong “yes” is worse than no answer, so every result shows its limits.">
          <dl className="border-b border-rule">
            {[['Proofs', 'They are checked against the verification key on chain. One whose account has no key there yet is reported as not checked.'], ['Signatures', 'They are not verified. Every result says so.'], ['Custom tokens', 'Not supported yet. You get “No verdict”, never a false pass.'], ['Your transaction', 'It is processed in memory and is not stored.']].map(([a, b]) => (
              <div key={a} className="grid gap-x-10 gap-y-0.5 border-t border-rule py-4 wide:grid-cols-[240px_minmax(0,1fr)]"><dt className="label">{a}</dt><dd className="text-pretty text-mute">{b}</dd></div>
            ))}
          </dl>
        </Part>
        <section data-section className="lane">
          <Pulse beat="faint" />
          <div className="pt-7 pb-28 wide:pt-3 wide:pb-44">
            <h2 className="title-hero wide:text-[80px]">Will yours survive?</h2>
            <div className="mt-8">{open(big)}</div>
          </div>
        </section>
      </div>
    </div>
  );
}
