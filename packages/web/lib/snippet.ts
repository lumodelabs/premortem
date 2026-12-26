import type { Failure } from '@lumode/premortem-core';
import { formatJson } from './json';
import type { Snippet } from './types';

const ACC = 'body.preconditions.account';

/** Where in the transaction JSON the cause of a failure sits (relative to the account update). */
function pathFor(f: Failure): string | null {
  switch (f.code) {
    case 'Account_app_state_precondition_unsatisfied':
      return typeof f.detail === 'number' ? `${ACC}.state[${f.detail}]` : `${ACC}.state`;
    case 'Account_nonce_precondition_unsatisfied': return `${ACC}.nonce`;
    case 'Account_balance_precondition_unsatisfied': return `${ACC}.balance`;
    case 'Account_delegate_precondition_unsatisfied': return `${ACC}.delegate`;
    case 'Account_is_new_precondition_unsatisfied': return `${ACC}.isNew`;
    case 'Account_proved_state_precondition_unsatisfied': return `${ACC}.provedState`;
    case 'Account_receipt_chain_hash_precondition_unsatisfied': return `${ACC}.receiptChainHash`;
    case 'Account_action_state_precondition_unsatisfied': return `${ACC}.actionState`;
    case 'Valid_while_precondition_unsatisfied': return 'body.preconditions.validWhile';
    case 'Protocol_state_precondition_unsatisfied': return 'body.preconditions.network';
    default:
      return f.code.startsWith('Update_not_permitted_') ? 'body.authorizationKind' : null;
  }
}

/** A few lines of the (re-formatted) transaction around the cause. `null` when it cannot be located. */
export function snippetFor(f: Failure, tx: unknown): Snippet | null {
  const rel = pathFor(f);
  let base: string;
  if ((f.code === 'Account_nonce_precondition_unsatisfied' && f.accountUpdate === 'fee-payer') || f.code === 'Incorrect_nonce' || f.code === 'Fee_payer_nonce_must_increase') {
    base = 'feePayer.body.nonce';
  } else if (rel && typeof f.accountUpdate === 'number') {
    base = `accountUpdates[${f.accountUpdate}].${rel}`;
  } else {
    return null;
  }
  const { lines: all, spans } = formatJson(tx);
  const s = spans.get(base);
  if (!s) return null;
  const from = Math.max(0, s.line - 2);
  const to = Math.min(all.length - 1, s.line + 2);
  const lines = [];
  for (let i = from; i <= to; i++) lines.push({ n: i + 1, text: all[i]!, ...(i === s.line ? { hit: true } : {}) });
  const where = base.startsWith('feePayer') ? 'feePayer' : base.split('.')[0]!;
  return { path: where, lines };
}
