import { MINA_TOKEN_ID as MINA } from '../../lib/format';
import type { Failure, SimulationResult, Snippet, TxDetails, UpdateDetails } from '../../lib/types';

const K = {
  kA: 'B62qkAx7mNpR4vTqW9cLh2sYdE6uJfB3nZ8aGtV5rQwXoMiP1G82U',
  rS: 'B62qrSb4Jw8eKpN2xHqT6mVcR9yLfD3aGzU7nWtE5sXoQiMv1dWjH',
  op: 'B62qopF3nRt7KxWm2QaL9vYcE5sHuJd8BzG4pNwT6rXqVi1eMTbas',
  nw: 'B62qnV6hTq2LmXe8RwKp4sJcY9aFdB7uGzN3tWrE5oQxMi1vHk7Rc',
};

/** Only what is set. Nothing to say means no row. */
const det = (callDepth: number, o: { pre?: string; net?: string; upd?: string; perm?: string; events?: string } = {}): UpdateDetails => ({
  callDepth,
  fields: ([['Account preconditions', o.pre], ['Network preconditions', o.net], ['Updates', o.upd], ['Permission changes', o.perm], ['Events and actions', o.events]] as const)
    .flatMap(([label, value]) => (value ? [{ label, value }] : [])),
});

const base = {
  feePayer: { publicKey: K.kA, fee: '0.1 MINA', nonce: '3' },
  diff: [],
  preflight: [
    { kind: 'nonce', accountUpdate: 'fee-payer', passed: true, expected: '3', actual: '3' },
    { kind: 'provedState', accountUpdate: 1, passed: true, expected: 'true', actual: 'true' },
  ],
  normalizations: [
    { kind: 'alias-keys', description: '2 public key(s) replaced by throwaway keys we control, because the ledger verifies signatures. Output is mapped back to the real keys.', checkedIn: 'not-checked' },
    { kind: 'fee-payer-nonce', accountUpdate: 'fee-payer', description: 'Fee payer nonce replaced by the nonce of the mirrored account (the real nonce was compared in pre-flight).', before: '3', after: '0', checkedIn: 'pre-flight' },
    { kind: 'network-state', description: 'Ledger network state set to the latest block of the selected network.', checkedIn: 'not-checked' },
  ],
  proofs: [{ accountUpdate: 1, publicKey: K.rS, result: 'valid' as const, networkId: 'mainnet' }],
  assumptions: [
    'Proofs were verified against the verification keys the accounts have on chain, on the transaction as you sent it. The ledger copy does not check them again.',
    'Signatures are not verified; the transaction is re-signed with throwaway keys (every real key is replaced by one).',
    'Nonce, actionState, provedState and receiptChainHash preconditions were checked by premortem itself (pre-flight), not by the ledger.',
  ],
  limitations: [],
  meta: { source: 'https://api.minascan.io/node/mainnet/v1/graphql', blockchainLength: '582518', globalSlotSinceGenesis: '1058855', o1js: '2.x', durationMs: 1243 },
} satisfies Partial<SimulationResult>;

const stale = (cancelled: number[]): Failure => ({
  code: 'Account_app_state_precondition_unsatisfied',
  title: 'App state precondition not met',
  accountUpdate: 1,
  account: { publicKey: K.rS, tokenId: MINA },
  detail: 0,
  origin: 'ledger',
  explanation: {
    summary: 'AU #1 (B62qrS…dWjH) expected appState[0] to be 11, but the chain has 55.',
    expected: 'appState[0] = 11', actual: 'appState[0] = 55',
    likelyCause: 'Another transaction may have changed this account after you built your transaction. The usual reason is that the state moved between building the transaction and now.',
    fix: 'Rebuild the transaction against the current chain state, or relax the precondition.',
  },
  cancelledAccountUpdates: cancelled,
});

export const failed: SimulationResult = {
  ...base,
  status: 'failed',
  failures: [stale([0])],
  accountUpdates: [
    { index: 0, publicKey: K.kA, tokenId: MINA, authorization: 'signature', balanceChange: '-1 MINA', status: 'cancelled' },
    { index: 1, publicKey: K.rS, tokenId: MINA, authorization: 'proof', balanceChange: '0 MINA', status: 'failed' },
  ],
};
export const failedDetails: TxDetails = {
  0: det(0),
  1: det(0, { pre: 'appState[0] = 11', upd: 'appState[0] → 99', events: '1 event' }),
};
export const failedSnippets: Record<number, Snippet> = {
  0: { path: 'accountUpdates[1]', lines: [
    { n: 31, text: '"preconditions": {' },
    { n: 32, text: '  "account": {' },
    { n: 33, text: '    "state": ["11", null, null, null, null, null, null, null]', hit: true },
    { n: 34, text: '  },' },
  ] },
};

export const failedMulti: SimulationResult = {
  ...base,
  status: 'failed',
  feePayer: { ...base.feePayer, nonce: '5' },
  preflight: [
    { kind: 'nonce', accountUpdate: 'fee-payer', passed: false, expected: '5', actual: '0' },
    base.preflight[1]!,
  ],
  failures: [
    { code: 'Incorrect_nonce', title: 'Fee payer nonce is wrong', accountUpdate: 'fee-payer', origin: 'preflight',
      explanation: { summary: 'The fee payer B62qkA…G82U used nonce 5, but the account is at nonce 0.', expected: '5', actual: '0',
        likelyCause: 'The transaction was signed with a nonce that is not the account’s current one.',
        fix: 'Rebuild and re-sign the transaction with the account’s current nonce.' },
      cancelledAccountUpdates: [] },
    stale([0, 3]),
    { code: 'Update_not_permitted_app_state', title: 'Not allowed to edit app state', accountUpdate: 2, origin: 'ledger',
      explanation: { summary: 'AU #2 (B62qrS…dWjH) edits the app state, but the account’s editState permission requires proof or signature and the update was authorized with none.', expected: 'editState: proof or signature', actual: 'authorized with none',
        likelyCause: 'The account update was built without a proof or a signature.',
        fix: 'Authorize the update with a proof from the zkApp method, or sign it with the account’s key.' },
      cancelledAccountUpdates: [] },
    { code: 'Invalid_fee_excess', title: 'Nobody pays the account creation fee', accountUpdate: 4, origin: 'ledger',
      explanation: { summary: 'The transaction creates 1 new account(s) in AU #4, which costs 1 MINA in creation fees, but no account update pays it (the balance changes add up to 0 MINA, they must add up to -1 MINA).', expected: '-1 MINA', actual: '0 MINA',
        likelyCause: 'The receiving account does not exist on this network yet.',
        fix: 'Add AccountUpdate.fundNewAccount(feePayer) before the payment so the fee payer covers the creation fee.' },
      cancelledAccountUpdates: [] },
  ],
  accountUpdates: [
    { index: 0, publicKey: K.kA, tokenId: MINA, authorization: 'signature', balanceChange: '-1 MINA', status: 'cancelled' },
    { index: 1, publicKey: K.rS, tokenId: MINA, authorization: 'proof', balanceChange: '0 MINA', status: 'failed' },
    { index: 2, publicKey: K.rS, tokenId: MINA, authorization: 'none', balanceChange: '0 MINA', status: 'failed' },
    { index: 3, publicKey: K.op, tokenId: MINA, authorization: 'none', balanceChange: '+1 MINA', status: 'cancelled' },
    { index: 4, publicKey: K.nw, tokenId: MINA, authorization: 'none', balanceChange: '0 MINA', status: 'failed' },
  ],
};
export const failedMultiDetails: TxDetails = {
  0: det(0),
  1: det(0, { pre: 'appState[0] = 11', upd: 'appState[0] → 99', events: '1 event' }),
  2: det(1, { upd: 'appState[1] → 7' }),
  3: det(2),
  4: det(0, { pre: 'isNew = true' }),
};

export const failedProof: SimulationResult = {
  ...base,
  status: 'failed',
  proofs: [{ accountUpdate: 1, publicKey: K.rS, result: 'invalid', networkId: 'mainnet' }],
  failures: [{
    code: 'Invalid_proof', title: 'The proof does not verify', accountUpdate: 1, account: { publicKey: K.rS, tokenId: MINA }, detail: 'invalid', origin: 'preflight',
    explanation: {
      summary: 'The proof of AU #1 (B62qrS…dWjH) does not verify against the verification key this account has on chain. The node refuses it before it reaches a block.',
      expected: 'a proof for verification key 2918…0441', actual: 'a proof that does not verify',
      likelyCause: 'The contract was compiled from different code than the one deployed, or the account update was changed after it was proved (by code or by a wallet), or the proof was made for another network.',
      fix: 'Compile the same contract version that is deployed, prove the transaction again on the right network, and send it exactly as proved.',
    },
    cancelledAccountUpdates: [],
  }],
  accountUpdates: failedMulti.accountUpdates.slice(0, 2).map((u) => ({ ...u, status: u.index === 1 ? 'failed' as const : 'not-run' as const })),
};
export const failedProofDetails: TxDetails = { 0: det(0), 1: failedMultiDetails[1]! };

const denied = failedMulti.failures[2]!;
export const failedPermission: SimulationResult = {
  ...base,
  status: 'failed',
  failures: [{ ...denied, cancelledAccountUpdates: [0, 1] }],
  accountUpdates: failedMulti.accountUpdates.slice(0, 3).map((u) => ({ ...u, status: u.index === 2 ? 'failed' as const : 'cancelled' as const })),
};
export const failedPermissionDetails: TxDetails = { 0: det(0), 1: failedMultiDetails[1]!, 2: failedMultiDetails[2]! };

/** 30 account updates, to see the tree under load. */
const keys = [K.kA, K.rS, K.op, K.nw];
export const failedLong: SimulationResult = {
  ...base,
  status: 'failed',
  failures: [{ ...stale(Array.from({ length: 30 }, (_, i) => i).filter((i) => i !== 17)), accountUpdate: 17,
    explanation: { ...stale([]).explanation, summary: 'AU #17 (B62qrS…dWjH) expected appState[0] to be 11, but the chain has 55.' } }],
  accountUpdates: Array.from({ length: 30 }, (_, index) => ({
    index, publicKey: keys[index === 17 ? 1 : index % 4]!, tokenId: MINA, authorization: index === 17 ? 'proof' as const : (['signature', 'proof', 'none'] as const)[index % 3]!,
    balanceChange: ['-1 MINA', '0 MINA', '+1 MINA'][index % 3]!, status: index === 17 ? 'failed' as const : 'cancelled' as const,
  })),
};
export const failedLongDetails: TxDetails = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [i, det(i % 5 === 0 ? 0 : i % 5 > 2 ? 2 : 1, i === 17 ? { pre: 'appState[0] = 11', upd: 'appState[0] → 99' } : {})]));

export const success: SimulationResult = {
  ...base,
  status: 'success',
  failures: [],
  feePayer: { ...base.feePayer, nonce: '0' },
  preflight: [{ kind: 'nonce', accountUpdate: 'fee-payer', passed: true, expected: '0', actual: '0' }, base.preflight[1]!],
  accountUpdates: [
    { index: 0, publicKey: K.kA, tokenId: MINA, authorization: 'signature', balanceChange: '-1 MINA', status: 'ok' },
    { index: 1, publicKey: K.rS, tokenId: MINA, authorization: 'proof', balanceChange: '0 MINA', status: 'ok' },
    { index: 2, publicKey: K.op, tokenId: MINA, authorization: 'none', balanceChange: '+1 MINA', status: 'ok' },
  ],
  diff: [
    { publicKey: K.kA, tokenId: MINA, created: false, changes: [{ field: 'balance', before: '6500000000', after: '5400000000' }, { field: 'nonce', before: '0', after: '1' }] },
    { publicKey: K.op, tokenId: MINA, created: false, changes: [{ field: 'balance', before: '219366805', after: '1219366805' }] },
    { publicKey: K.nw, tokenId: MINA, created: true, changes: [{ field: 'balance', before: undefined, after: '5000000000' }] },
    { publicKey: K.rS, tokenId: MINA, created: false, changes: [
      ...[['11', '99'], ['0', '7'], ['0', '1'], ['4', '5'], ['0', '42'], ['0', '3'], ['8', '9'], ['0', '1']].map(([before, after], i) => ({ field: `appState[${i}]`, before, after })),
      { field: 'permissions.editState', before: 'signature', after: 'proof' },
      { field: 'permissions.send', before: 'signature', after: 'proof' },
      { field: 'verificationKey.hash', before: '2918…0441', after: '1337…8260' },
      { field: 'permissions.setVerificationKey.txnVersion', before: '2', after: '3' },
      { field: 'permissions.access.txnVersion', before: '2', after: '3' },
    ] },
  ],
};
export const successDetails: TxDetails = {
  0: det(0),
  1: det(0, { pre: 'appState[0] = 11', upd: 'appState[0] → 99', events: '2 events' }),
  2: det(1),
};

export const unsupported: SimulationResult = {
  ...base,
  status: 'unsupported',
  failures: [],
  preflight: [base.preflight[0]!],
  accountUpdates: [
    { index: 0, publicKey: K.kA, tokenId: 'wSHVcustomtoken4kQx', authorization: 'signature', balanceChange: '0', status: 'not-run' },
  ],
  limitations: ['This transaction uses 1 custom token id(s). Custom tokens are not supported yet, so no verdict is given.'],
};
export const unsupportedDetails: TxDetails = { 0: det(0) };

export const exampleTx = JSON.stringify({
  feePayer: { body: { publicKey: 'B62qkA…G82U', fee: '100000000', nonce: '3' }, authorization: '7mX…' },
  accountUpdates: [
    { body: { publicKey: 'B62qkA…G82U', balanceChange: { magnitude: '1000000000', sgn: 'Negative' }, callDepth: 0 } },
    { body: { publicKey: 'B62qrS…dWjH', preconditions: { account: { state: ['11', null, null, null, null, null, null, null] } }, callDepth: 0 } },
  ],
  memo: 'E4Yd…',
}, null, 2);

export const wrongTx = JSON.stringify({ kind: 'payment', to: 'B62qop…Tbas', amount: '1000000000', fee: '100000000' }, null, 2);
