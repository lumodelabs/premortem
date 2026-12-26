import { describe, expect, it } from 'vitest';
import { ALL_CODES } from '@lumode/premortem-core';
import { describeAccountUpdate, txDetails } from '../lib/account-update';
import { compare, formatNanomina, shortKey, tokenLabel } from '../lib/format';
import { HASH_PATTERN, looksLikeHash } from '../lib/hash';
import { verificationNote } from '../lib/verification';
import { exampleAccountKey, exampleFailure, otherFailures } from '../lib/landing-data';
import { themeKey, themeScript } from '../lib/theme-script';
import { formatJson } from '../lib/json';
import { networkName, networkReady } from '../lib/network';
import { snippetFor } from '../lib/snippet';
import type { Failure } from '../lib/types';
import { validateTx } from '../components/TxInput';
import { HASH_PATTERN as CORE_HASH_PATTERN } from '../../core/src/lookup';
import { verificationNote as coreNote } from '../../core/src/verification';

const K1 = 'B62qkAx7mNpR4vTqW9cLh2sYdE6uJfB3nZ8aGtV5rQwXoMiP1G82U';
const DEFAULT = 'wSHV2S4qX9jFsLjQo8r1BsMLH2ZRKsZx6EJd1sbozGPieEC4Jf';

describe('format', () => {
  it('formats MINA like the CLI, with BigInt', () => {
    expect(formatNanomina('1000000000')).toBe('1 MINA');
    expect(formatNanomina('-1100000000')).toBe('-1.1 MINA');
    expect(formatNanomina('219366805')).toBe('0.219366805 MINA');
    expect(formatNanomina('123456789012345678901')).toBe('123456789012.345678901 MINA');
    expect(formatNanomina('0')).toBe('0 MINA');
  });
  it('leaves what is not a number as it is', () => {
    expect(formatNanomina('0.1 MINA')).toBe('0.1 MINA');
  });
  it('shortens keys and labels tokens', () => {
    expect(shortKey(K1)).toBe('B62qkA…G82U');
    expect(tokenLabel(DEFAULT)).toBe('MINA');
    expect(tokenLabel('wXyZ1234abcdefghijklmnopqrstuvwxyz0000k9Qx')).toContain('custom token');
  });
});

describe('the input check', () => {
  it('says what it found', () => {
    expect(validateTx('').state).toBe('empty');
    expect(validateTx('   ').state).toBe('empty');
    expect(validateTx('{nope').state).toBe('invalid-json');
    expect(validateTx('{"kind":"payment"}')).toEqual({ state: 'not-zkapp', missing: ['feePayer', 'accountUpdates'] });
    expect(validateTx('{"feePayer":{},"accountUpdates":[{},{}]}')).toEqual({ state: 'valid', accountUpdates: 2 });
  });
  it('does not mistake JSON that is not an object for a transaction', () => {
    expect(validateTx('[1,2]').state).toBe('not-zkapp');
    expect(validateTx('null').state).toBe('not-zkapp');
    expect(validateTx('42').state).toBe('not-zkapp');
  });
});

describe('transaction hashes in the input', () => {
  const HASH = '5Jtgz9cWhDpNxhZmYM7GgemmiaUsCRgYrpJVzSbUur7vdRnEa1Jm';
  it('are recognised, with surrounding whitespace', () => {
    expect(validateTx(`  ${HASH}\n`)).toEqual({ state: 'hash' });
    expect(looksLikeHash(HASH)).toBe(true);
  });
  it('are not confused with JSON, keys or text', () => {
    expect(validateTx('B62qkAhMYM7NWh2M5MABFwpNoqgzoweHr3bv6srWM43bwQMh2pVG82U').state).toBe('invalid-json');
    expect(validateTx('5J').state).toBe('invalid-json');
    expect(validateTx('{"a":1}').state).toBe('not-zkapp');
  });
  it('use the same rule as the server (@lumode/premortem-core)', () => {
    expect(HASH_PATTERN.source).toBe(CORE_HASH_PATTERN.source);
  });
});

describe('the network', () => {
  it('names itself', () => {
    expect(networkName({ kind: 'mainnet' })).toBe('Mainnet');
    expect(networkName({ kind: 'demo' })).toBe('Demo chain');
    expect(networkName({ kind: 'custom', url: 'x' })).toBe('Your endpoint');
  });
  it('does not run on an empty or invalid custom URL', () => {
    expect(networkReady({ kind: 'mainnet' })).toBe(true);
    expect(networkReady({ kind: 'custom', url: '' })).toBe(false);
    expect(networkReady({ kind: 'custom', url: 'graphql' })).toBe(false);
    expect(networkReady({ kind: 'custom', url: 'ftp://x/graphql' })).toBe(false);
    expect(networkReady({ kind: 'custom', url: ' https://node.example/graphql ' })).toBe(true);
  });
});

describe('formatJson', () => {
  const tx = { feePayer: { body: { nonce: '3' } }, accountUpdates: [{ body: { state: ['11', null, null], n: { lower: '0' } } }], memo: 'x' };
  it('keeps arrays of plain values on one line', () => {
    const { lines } = formatJson(tx);
    expect(lines.some((l) => l.includes('"state": ["11", null, null]'))).toBe(true);
  });
  it('is valid JSON when joined', () => {
    expect(JSON.parse(formatJson(tx).lines.join('\n'))).toEqual(tx);
  });
  it('remembers where every value sits', () => {
    const { lines, spans } = formatJson(tx);
    const s = spans.get('accountUpdates[0].body.state[0]')!;
    expect(lines[s.line]!.slice(s.start, s.end)).toBe('"11"');
    const n = spans.get('feePayer.body.nonce')!;
    expect(lines[n.line]!.slice(n.start, n.end)).toBe('"3"');
  });
  it('handles empty and big arrays and nested arrays of objects', () => {
    const v = { a: [], b: Array.from({ length: 50 }, (_, i) => i), c: [{ x: 1 }, { x: 2 }], d: {} };
    expect(JSON.parse(formatJson(v).lines.join('\n'))).toEqual(v);
  });
});

const failure = (over: Partial<Failure>): Failure => ({
  code: 'X',
  title: 'x',
  accountUpdate: 0,
  origin: 'ledger',
  explanation: { summary: 's', likelyCause: 'c', fix: 'f' },
  cancelledAccountUpdates: [],
  ...over,
});

describe('snippetFor', () => {
  const tx = {
    feePayer: { body: { publicKey: K1, fee: '1', nonce: '5' } },
    accountUpdates: [
      { body: { preconditions: { account: { state: [null, null], nonce: null } }, authorizationKind: { isSigned: true } } },
      { body: { preconditions: { account: { state: ['11', null], nonce: { lower: '3', upper: '3' } } }, authorizationKind: { isSigned: false, isProved: true } } },
    ],
  };
  it('points at the failing appState entry', () => {
    const s = snippetFor(failure({ code: 'Account_app_state_precondition_unsatisfied', accountUpdate: 1, detail: 0 }), tx)!;
    expect(s.path).toBe('accountUpdates[1]');
    const hit = s.lines.filter((l) => l.hit);
    expect(hit).toHaveLength(1);
    expect(hit[0]!.text).toContain('"state": ["11", null]');
  });
  it('points at the fee payer nonce', () => {
    const s = snippetFor(failure({ code: 'Account_nonce_precondition_unsatisfied', accountUpdate: 'fee-payer' }), tx)!;
    expect(s.path).toBe('feePayer');
    expect(s.lines.find((l) => l.hit)!.text).toContain('"nonce": "5"');
  });
  it('points permission failures at the authorization kind', () => {
    const s = snippetFor(failure({ code: 'Update_not_permitted_app_state', accountUpdate: 0 }), tx)!;
    expect(s.lines.find((l) => l.hit)!.text).toContain('"authorizationKind"');
  });
  it('gives up honestly when it cannot locate the cause', () => {
    expect(snippetFor(failure({ code: 'Invalid_fee_excess', accountUpdate: 1 }), tx)).toBeNull();
    expect(snippetFor(failure({ code: 'Account_app_state_precondition_unsatisfied', accountUpdate: 9, detail: 0 }), tx)).toBeNull();
  });
});

describe('what an opened step shows', () => {
  it('reads depth and only the groups that are set', () => {
    const au = {
      body: {
        callDepth: 2,
        balanceChange: { magnitude: '1000000000', sgn: 'Negative' },
        incrementNonce: true,
        events: [['1'], ['2']],
        actions: [],
        preconditions: { account: { state: ['11', null], nonce: { lower: '3', upper: '3' }, isNew: true }, network: { blockchainLength: { lower: '0', upper: '10' }, stakingEpochData: { seed: null } }, validWhile: { lower: '1', upper: '2' } },
        update: { appState: [null, '7'], permissions: {}, delegate: null },
      },
    };
    const d = describeAccountUpdate(au);
    expect(d.callDepth).toBe(2);
    const g = Object.fromEntries(d.fields.map((x) => [x.label, x.value]));
    expect(g['Account preconditions']).toBe('appState[0] = 11\nnonce = 3\nisNew = true');
    expect(g['Network preconditions']).toBe('blockchainLength = 0 .. 10\nvalidWhile = 1 .. 2');
    expect(g['Updates']).toBe('appState[1] → 7\nnonce +1');
    expect(g['Permission changes']).toBe('sets new permissions');
    expect(g['Events and actions']).toBe('2 events, 0 actions');
  });
  it('leaves a field out when it is not set, and survives a missing update', () => {
    expect(describeAccountUpdate({ body: { preconditions: { account: {}, network: {} }, update: {} } })).toEqual({ callDepth: 0, fields: [] });
    expect(describeAccountUpdate(undefined)).toEqual({ callDepth: 0, fields: [] });
  });
  it('is read for every account update, by index', () => {
    const d = txDetails({ accountUpdates: [{ body: { callDepth: 0 } }, { body: { callDepth: 1 } }] });
    expect([d[0]!.callDepth, d[1]!.callDepth]).toEqual([0, 1]);
    expect(txDetails(null)).toEqual({});
  });
});

describe('compare() names the two values', () => {
  const f = (code: string, expected?: string, actual?: string) => failure({ code, explanation: { summary: 's', likelyCause: 'c', fix: 'f', expected, actual } });
  it('splits a field that is the same on both sides', () => {
    const c = compare(f('Account_app_state_precondition_unsatisfied', 'appState[0] = 11', 'appState[0] = 55'), 'Mainnet')!;
    expect(c).toMatchObject({ field: 'appState[0]', expected: '11', actual: '55' });
    expect(c.labels).toEqual(['Your transaction expects', 'Mainnet has']);
  });
  it('says nothing when the failure has no values', () => {
    expect(compare(f('Cancelled'), 'Mainnet')).toBeNull();
  });
  // Every code that carries an expected and a found value must have its own labels, never the bare "Expected" and "Found".
  const withValues = [
    'Account_action_state_precondition_unsatisfied', 'Account_app_state_precondition_unsatisfied', 'Account_balance_precondition_unsatisfied',
    'Account_delegate_precondition_unsatisfied', 'Account_is_new_precondition_unsatisfied', 'Account_nonce_precondition_unsatisfied',
    'Account_proved_state_precondition_unsatisfied', 'Account_receipt_chain_hash_precondition_unsatisfied', 'Protocol_state_precondition_unsatisfied',
    'Valid_while_precondition_unsatisfied', 'Incorrect_nonce', 'Fee_payer_nonce_must_increase', 'Unexpected_verification_key_hash',
    'Invalid_fee_excess', 'Overflow', 'Source_insufficient_balance', 'Source_minimum_balance_violation', 'Amount_insufficient_to_create_account',
    'Fee_payer_not_found', 'Fee_below_pool_minimum',
    ...ALL_CODES.filter((c) => c.startsWith('Update_not_permitted_')),
  ];
  it.each(withValues)('%s', (code) => {
    expect(ALL_CODES).toContain(code);
    expect(compare(f(code, 'a', 'b'), 'Devnet')!.labels).not.toEqual(['Expected', 'Found']);
  });
  it('knows every code it labels', () => {
    for (const code of withValues) expect(ALL_CODES).toContain(code);
  });
});

describe('what was verified', () => {
  const p = (result: string) => ({ accountUpdate: 0, publicKey: 'B62q', result, networkId: 'testnet' }) as any;
  it('says the same words as core, in every case', () => {
    for (const proofs of [[], [p('valid')], [p('invalid')], [p('valid'), p('no-verification-key')], [p('no-verification-key')], [p('stale-key')]]) {
      expect(verificationNote(proofs)).toBe(coreNote(proofs));
    }
  });
  it('always says signatures are not verified, and never claims proofs were checked when they were not', () => {
    expect(verificationNote([])).toBe('Signatures are not verified.');
    expect(verificationNote([p('valid')])).toBe('Proofs were checked. Signatures are not verified.');
    expect(verificationNote([p('no-verification-key')])).toMatch(/^1 of 1 proof could not be checked/);
    expect(verificationNote([p('valid'), p('no-verification-key')])).toMatch(/^1 of 2 proofs could not be checked/);
  });
  it('shows no expected/found panel for an invalid proof (both values are sentences)', () => {
    const f = { code: 'Invalid_proof', title: 'x', accountUpdate: 0, origin: 'preflight', cancelledAccountUpdates: [], explanation: { summary: 's', expected: 'a proof', actual: 'no proof', likelyCause: 'c', fix: 'f' } } as Failure;
    expect(compare(f, 'Mainnet')).toBeNull();
  });
});

describe('front page data', () => {
  it('only shows failure codes premortem really reports', () => {
    for (const code of [exampleFailure.code, ...otherFailures.map((f) => f.code)]) expect(ALL_CODES).toContain(code);
  });
  it('the example failure fills the expected/found panel and points at the example account', () => {
    expect(compare(exampleFailure, 'Mainnet')).toMatchObject({ field: 'appState[0]', expected: '11', actual: '55' });
    expect(exampleFailure.account?.publicKey).toBe(exampleAccountKey);
    expect(exampleAccountKey).toMatch(/^B62q/);
  });
});

describe('theme script (runs before the first paint, on both pages)', () => {
  /** Run the script against a fake page. */
  function run(opts: { saved?: string; query?: string; broken?: boolean }) {
    const doc = { documentElement: { dataset: {} as Record<string, string> } };
    const storage = { getItem: (k: string) => (opts.broken ? (() => { throw new Error('private mode'); })() : k === themeKey ? opts.saved ?? null : null) };
    new Function('document', 'localStorage', 'location', 'URLSearchParams', themeScript)(doc, storage, { search: opts.query ?? '' }, URLSearchParams);
    return doc.documentElement.dataset.theme;
  }
  it('uses the saved theme', () => expect(run({ saved: 'dark' })).toBe('dark'));
  it('leaves the default (light) alone when nothing is saved or the value is unknown', () => {
    expect(run({})).toBeUndefined();
    expect(run({ saved: 'purple' })).toBeUndefined();
  });
  it('lets ?theme= win over the saved one', () => expect(run({ saved: 'light', query: '?theme=dark' })).toBe('dark'));
  it('does not throw when storage is not available', () => expect(run({ broken: true })).toBeUndefined());
  it('uses the same key as the app', () => expect(themeKey).toBe('premortem-theme'));
});
