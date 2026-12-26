import type { Failure } from './types';
import { MINA_TOKEN_ID } from './format';

/** What the front page shows as its example. Small on purpose: the app's test fixtures stay out of the production bundle. */
const accountKey = 'B62qrSb4Jw8eKpN2xHqT6mVcR9yLfD3aGzU7nWtE5sXoQiMv1dWjH';

/** The failure the front page explains in full. */
export const exampleFailure: Failure = {
  code: 'Account_app_state_precondition_unsatisfied',
  title: 'App state precondition not met',
  accountUpdate: 1,
  account: { publicKey: accountKey, tokenId: MINA_TOKEN_ID },
  detail: 0,
  origin: 'ledger',
  explanation: {
    summary: 'AU #1 (B62qrS…dWjH) expected appState[0] to be 11, but the chain has 55.',
    expected: 'appState[0] = 11', actual: 'appState[0] = 55',
    likelyCause: 'Another transaction may have changed this account after you built your transaction. The usual reason is that the state moved between building the transaction and now.',
    fix: 'Rebuild the transaction against the current chain state, or relax the precondition.',
  },
  cancelledAccountUpdates: [0],
};

/** Other failures it can explain, listed under the example. */
export const otherFailures: { code: string; title: string }[] = [
  { code: 'Account_nonce_precondition_unsatisfied', title: 'Fee payer nonce is wrong' },
  { code: 'Update_not_permitted_app_state', title: 'Not allowed to edit app state' },
  { code: 'Invalid_fee_excess', title: 'Nobody pays the account creation fee' },
];

/** The account the example's "what would change" is about. */
export const exampleAccountKey = accountKey;
