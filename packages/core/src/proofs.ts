import { Mina, verify } from 'o1js';
import type { ZkappCommandJson } from './parse.js';
import { loadNetworks } from './source.js';
import type { ChainAccount, ProofCheck } from './types.js';

/**
 * The network ids to try for `network`. A named network has one (from config/networks.json). For a custom endpoint or a
 * state source we do not know which network it is, so both are tried; Mina only tells "mainnet" from everything else.
 */
export function proofNetworkIds(network?: string | { graphql: string[] }): string[] {
  const id = typeof network === 'string' ? loadNetworks()[network]?.networkId : undefined;
  return id ? [id] : ['testnet', 'mainnet'];
}

/**
 * Verify the proofs of a transaction, as sent: real keys, real account updates, the verification keys the accounts
 * have on chain now. The mirror cannot do this (it works on a rewritten copy, and the ledger does not check proofs).
 *
 * A proof commits to the hash of its account update, and that hash includes the network id, so the id has to be
 * the one the proof was made for. `networkIds` lists what to try, in order; the first that verifies wins.
 * Needs initializeBindings() done and no other simulation running (it sets the active o1js instance for a moment).
 */
export async function checkProofs(
  tx: ZkappCommandJson,
  accounts: Map<string, ChainAccount>,
  networkIds: readonly string[],
  /** The transaction is already in a block: its proofs were accepted there, so a mismatch now means the key changed. */
  alreadyAccepted = false,
  /** Filled in: ms spent reading the transaction, and ms spent in o1js' verify(). */
  timing?: { prepareMs: number; verifyMs: number },
): Promise<ProofCheck[]> {
  const proved = tx.accountUpdates.map((au: any, i: number) => [au, i] as const).filter(([au]) => au.body.authorizationKind.isProved);
  if (proved.length === 0) return [];

  /**
   * The key an update is checked against: the one on chain, unless an earlier update of this transaction sets a new
   * one on the same account (a deploy followed by a call). An update's own key change comes after its authorization.
   */
  const keyFor = (au: any, index: number): string | undefined => {
    let data: string | undefined = (accounts.get(`${au.body.publicKey}:${au.body.tokenId}`) as any)?.zkapp?.verificationKey?.data;
    for (let j = 0; j < index; j++) {
      const earlier = tx.accountUpdates[j] as any;
      if (earlier.body.publicKey === au.body.publicKey && earlier.body.tokenId === au.body.tokenId && earlier.body.update?.verificationKey?.data) {
        data = earlier.body.update.verificationKey.data;
      }
    }
    return data;
  };

  const previous = Mina.activeInstance;
  try {
    const checks: ProofCheck[] = [];
    for (const [au, i] of proved) {
      const publicKey: string = au.body.publicKey;
      const vkData = keyFor(au, i);
      const base = { accountUpdate: i, publicKey, networkId: networkIds[0] ?? 'testnet' };
      if (typeof au.authorization.proof !== 'string' || au.authorization.proof === '') {
        checks.push({ ...base, result: 'missing' });
        continue;
      }
      if (!vkData) {
        checks.push({ ...base, result: 'no-verification-key' });
        continue;
      }
      let found: ProofCheck | undefined;
      for (const networkId of networkIds) {
        if (await twice(() => verifyOne(tx, i, vkData, networkId, timing))) {
          found = { ...base, result: 'valid', networkId };
          break;
        }
      }
      checks.push(found ?? { ...base, result: alreadyAccepted ? 'stale-key' : 'invalid' });
    }
    return checks;
  } finally {
    Mina.setActiveInstance(previous);
  }
}

/**
 * A proof that does not verify is only reported as invalid after a second try. A verification that throws is also
 * treated as "did not verify" (a damaged proof throws), but an unrelated one-off failure in the verifier (seen once,
 * never reproduced) must not tell someone that a good proof is bad.
 */
export async function twice(check: () => Promise<boolean>): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      if (await check()) return true;
    } catch {
      /* try once more */
    }
  }
  return false;
}

async function verifyOne(tx: ZkappCommandJson, index: number, vkData: string, networkId: string, timing?: { prepareMs: number; verifyMs: number }): Promise<boolean> {
  const t0 = Date.now();
  // Only the id matters: nothing is fetched from this instance.
  Mina.setActiveInstance(Mina.Network({ networkId: networkId as any, mina: 'http://127.0.0.1:0/graphql' }));
  const parsed: any = Mina.Transaction.fromJSON(JSON.stringify(tx));
  const au = parsed.transaction.accountUpdates[index];
  const pi = au.toPublicInput(parsed.transaction);
  const t1 = Date.now();
  if (timing) timing.prepareMs += t1 - t0;
  const ok = await verify(
    { maxProofsVerified: 2, proof: au.authorization.proof, publicInput: [pi.accountUpdate.toString(), pi.calls.toString()], publicOutput: [] },
    vkData,
  );
  if (timing) timing.verifyMs += Date.now() - t1;
  return ok;
}
