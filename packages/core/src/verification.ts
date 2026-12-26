import type { ProofCheck } from './types.js';

/**
 * The one sentence every output shows about what was and was not verified. Signatures never are.
 * Proofs are, when the account has a verification key on chain to check them against.
 */
export function verificationNote(proofs: readonly Pick<ProofCheck, 'result'>[]): string {
  if (proofs.length === 0) return 'Signatures are not verified.';
  const unchecked = proofs.filter((p) => p.result === 'no-verification-key' || p.result === 'stale-key').length;
  if (unchecked === 0) return 'Proofs were checked. Signatures are not verified.';
  return `${unchecked} of ${proofs.length} proof${proofs.length === 1 ? '' : 's'} could not be checked. Signatures are not verified.`;
}
