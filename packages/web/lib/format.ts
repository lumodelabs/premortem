import type { AccountUpdateRef, Failure } from './types';

export const MINA_TOKEN_ID = 'wSHV2S4qX9jFsLjQo8r1BsMLH2ZRKsZx6EJd1sbozGPieEC4Jf';

export const shortKey = (k: string) => (k.length > 12 ? `${k.slice(0, 6)}…${k.slice(-4)}` : k);
export const isMina = (id: string) => id === MINA_TOKEN_ID;
export const tokenLabel = (id: string) => (isMina(id) ? 'MINA' : `${id.slice(0, 4)}…${id.slice(-4)}, custom token`);
export const refLabel = (r: AccountUpdateRef) => (r === 'fee-payer' ? 'Fee payer' : `Update #${r}`);
export const stepId = (r: AccountUpdateRef) => `step-${r}`;
export const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** "1219366805" -> "1.219366805 MINA". BigInt, so large balances stay exact. */
export function formatNanomina(raw: string): string {
  if (!/^-?\d+$/.test(raw)) return raw;
  const v = BigInt(raw);
  const abs = v < BigInt(0) ? -v : v;
  const unit = BigInt(1_000_000_000);
  const frac = (abs % unit).toString().padStart(9, '0').replace(/0+$/, '');
  return `${v < BigInt(0) ? '-' : ''}${abs / unit}${frac ? `.${frac}` : ''} MINA`;
}

/**
 * What to put side by side for a failure.
 * "appState[0] = 11" against "appState[0] = 55" becomes 11 against 55, with the field below.
 * Who expects what depends on the kind of error, so the labels do too.
 */
export function compare(f: Failure, network: string) {
  const { expected, actual } = f.explanation;
  if (expected === undefined && actual === undefined) return null;
  // Both values are sentences ("a proof for verification key …"), not numbers: the summary says it better.
  if (f.code === 'Invalid_proof') return null;
  // Every code the core can return that comes with an expected and a found value (47 codes in all; the rest have none).
  const c = f.code;
  const labels: [string, string] =
    /precondition|nonce/i.test(c) ? ['Your transaction expects', `${network} has`]            // Account_*, Protocol_state, Valid_while, nonce codes
    : c === 'Unexpected_verification_key_hash' ? ['Your proof was made for', `${network} has`] // the key in the transaction, then the one on the account
    : /^Update_not_permitted_/.test(c) ? ['The account requires', 'Your transaction is']
    : c === 'Invalid_fee_excess' ? ['Balance changes must add up to', 'They add up to']
    : c === 'Overflow' || c === 'Source_insufficient_balance' ? ['The transaction needs', 'The account has']
    : c === 'Source_minimum_balance_violation' ? ['The account must keep', 'The account has']
    : c === 'Amount_insufficient_to_create_account' ? ['A new account needs', 'It receives']
    : c === 'Fee_payer_not_found' ? ['The fee payer must be', `${network} has`]
    : c === 'Fee_below_pool_minimum' ? ['The pool requires', 'Your fee is']
    : ['Expected', 'Found'];
  const split = (v?: string) => v?.match(/^(\S+) = (.+)$/);
  const e = split(expected), a = split(actual);
  if (e && a && e[1] === a[1]) return { labels, field: e[1], expected: e[2] ?? '', actual: a[2] ?? '' };
  return { labels, field: undefined, expected: expected ?? 'Nothing', actual: actual ?? 'Nothing' };
}

/** Scrolls to a step, focuses it and marks it for a moment. */
export function goToStep(r: AccountUpdateRef) {
  const el = document.getElementById(stepId(r));
  if (!el) return;
  // The step may sit inside a folded group.
  for (let d = el.closest('details'); d; d = d.parentElement?.closest('details') ?? null) d.open = true;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' });
  el.focus({ preventScroll: true });
  el.classList.remove('found');
  void el.offsetWidth;
  el.classList.add('found');
}
