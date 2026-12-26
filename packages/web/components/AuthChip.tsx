import type { Authorization } from '../lib/types';

const words: Record<Authorization, string> = { signature: 'signature', proof: 'proof', none: 'no auth' };

/** Never coloured: premortem does not verify proofs or signatures. */
export function AuthChip({ authorization }: { authorization: Authorization }) {
  return <span className="whitespace-nowrap" title={authorization === 'none' ? 'Authorized with none' : `Authorized with a ${authorization}`}>{words[authorization]}</span>;
}
