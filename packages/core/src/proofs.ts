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
): Promise<ProofCheck[]> {
  const proved = tx.accountUpdates.map((au: any, i: number) => [au, i] as const).filter(([au]) => au.body.authorizationKind.isProved);
  if (proved.length === 0) return [];

  const previous = Mina.activeInstance;
  try {
    const checks: ProofCheck[] = [];
    for (const [au, i] of proved) {
      const publicKey: string = au.body.publicKey;
      const account = accounts.get(`${publicKey}:${au.body.tokenId}`);
      const vk = account?.zkapp?.verificationKey;
      const base = { accountUpdate: i, publicKey };
      if (typeof au.authorization.proof !== 'string' || au.authorization.proof === '') {
        checks.push({ ...base, result: 'missing', networkId: networkIds[0] ?? 'testnet' });
        continue;
      }
      if (!vk) {
        checks.push({ ...base, result: 'no-verification-key', networkId: networkIds[0] ?? 'testnet' });
        continue;
      }
      let found: ProofCheck | undefined;
      for (const networkId of networkIds) {
        if (await verifyOne(tx, i, vk.data, networkId)) {
          found = { ...base, result: 'valid', networkId };
          break;
        }
      }
      checks.push(found ?? { ...base, result: 'invalid', networkId: networkIds[0] ?? 'testnet' });
    }
    return checks;
  } finally {
    Mina.setActiveInstance(previous);
  }
}

async function verifyOne(tx: ZkappCommandJson, index: number, vkData: string, networkId: string): Promise<boolean> {
  try {
    // Only the id matters: nothing is fetched from this instance.
    Mina.setActiveInstance(Mina.Network({ networkId: networkId as any, mina: 'http://127.0.0.1:0/graphql' }));
    const parsed: any = Mina.Transaction.fromJSON(JSON.stringify(tx));
    const au = parsed.transaction.accountUpdates[index];
    const pi = au.toPublicInput(parsed.transaction);
    return await verify(
      { maxProofsVerified: 2, proof: au.authorization.proof, publicInput: [pi.accountUpdate.toString(), pi.calls.toString()], publicOutput: [] },
      vkData,
    );
  } catch {
    return false;
  }
}
