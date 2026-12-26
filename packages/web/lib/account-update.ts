import type { TxDetails, UpdateDetails } from './types';

const join = (lines: string[]) => lines.join('\n');
const rng = (r: { lower: string; upper: string }) => (r.lower === r.upper ? r.lower : `${r.lower} .. ${r.upper}`);

function flattenNetwork(node: unknown, prefix: string, out: string[]) {
  if (node === null || node === undefined) return;
  if (typeof node === 'object' && node !== null && 'lower' in node && 'upper' in node) {
    out.push(`${prefix} = ${rng(node as { lower: string; upper: string })}`);
  } else if (typeof node === 'object') {
    for (const [k, v] of Object.entries(node as Record<string, unknown>)) flattenNetwork(v, prefix ? `${prefix}.${k}` : k, out);
  } else {
    out.push(`${prefix} = ${String(node)}`);
  }
}

/** What an opened step shows besides what the result already has, read from the tx JSON. A group that is not set is left out. */
export function describeAccountUpdate(au: any): UpdateDetails {
  const b = au?.body ?? {};
  const acc = b.preconditions?.account ?? {};
  const accLines: string[] = [];
  (acc.state ?? []).forEach((v: string | null, i: number) => v != null && accLines.push(`appState[${i}] = ${v}`));
  if (acc.nonce) accLines.push(`nonce = ${rng(acc.nonce)}`);
  if (acc.balance) accLines.push(`balance = ${rng(acc.balance)}`);
  if (acc.delegate) accLines.push(`delegate = ${acc.delegate}`);
  if (acc.receiptChainHash) accLines.push(`receiptChainHash = ${acc.receiptChainHash}`);
  if (acc.actionState) accLines.push(`actionState = ${acc.actionState}`);
  if (acc.provedState != null) accLines.push(`provedState = ${acc.provedState}`);
  if (acc.isNew != null) accLines.push(`isNew = ${acc.isNew}`);

  const netLines: string[] = [];
  flattenNetwork(b.preconditions?.network, '', netLines);
  if (b.preconditions?.validWhile) netLines.push(`validWhile = ${rng(b.preconditions.validWhile)}`);

  const up = b.update ?? {};
  const upLines: string[] = [];
  (up.appState ?? []).forEach((v: string | null, i: number) => v != null && upLines.push(`appState[${i}] → ${v}`));
  if (up.delegate) upLines.push(`delegate → ${up.delegate}`);
  if (up.verificationKey) upLines.push('verificationKey → replaced');
  if (up.zkappUri) upLines.push(`zkappUri → ${up.zkappUri}`);
  if (up.tokenSymbol) upLines.push(`tokenSymbol → ${up.tokenSymbol}`);
  if (up.timing) upLines.push('timing → replaced');
  if (up.votingFor) upLines.push(`votingFor → ${up.votingFor}`);
  if (b.incrementNonce) upLines.push('nonce +1');
  if (b.implicitAccountCreationFee) upLines.push('pays the account creation fee');

  const events = Array.isArray(b.events) ? b.events.length : 0;
  const actions = Array.isArray(b.actions) ? b.actions.length : 0;
  const set = (label: string, value: string) => (value ? [{ label, value }] : []);
  return {
    callDepth: Number(b.callDepth ?? 0) || 0,
    fields: [
      ...set('Account preconditions', join(accLines)),
      ...set('Network preconditions', join(netLines)),
      ...set('Updates', join(upLines)),
      ...set('Permission changes', up.permissions ? 'sets new permissions' : ''),
      ...set('Events and actions', events || actions ? `${events} event${events === 1 ? '' : 's'}, ${actions} action${actions === 1 ? '' : 's'}` : ''),
    ],
  };
}

/** Details for every account update of the submitted transaction, by index. */
export function txDetails(tx: any): TxDetails {
  const out: TxDetails = {};
  (Array.isArray(tx?.accountUpdates) ? tx.accountUpdates : []).forEach((au: unknown, i: number) => { out[i] = describeAccountUpdate(au); });
  return out;
}
