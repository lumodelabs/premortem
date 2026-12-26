import type { SimulationResult } from './types';

/** The sentence every screen shows about what was verified. Same words as core's `verificationNote` (a test checks it). */
export function verificationNote(proofs: SimulationResult['proofs']): string {
  if (proofs.length === 0) return 'Signatures are not verified.';
  const unchecked = proofs.filter((p) => p.result === 'no-verification-key' || p.result === 'stale-key').length;
  if (unchecked === 0) return 'Proofs were checked. Signatures are not verified.';
  return `${unchecked} of ${proofs.length} proof${proofs.length === 1 ? '' : 's'} could not be checked. Signatures are not verified.`;
}
