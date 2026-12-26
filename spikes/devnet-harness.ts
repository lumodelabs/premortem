// Shared devnet harness: for each case build a tx, predict it with premortem's simulate(), send it for real, read what
// the chain did, and compare. Sequential on purpose: every case waits for inclusion so the next one simulates against
// fresh state. Uses the throwaway deployer from spikes/.keys (gitignored). Results (public hashes only) go to a JSON file
// next to the scripts. Used by s5-devnet-round.ts and s7-devnet-e2e.ts.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { Mina, PrivateKey, PublicKey, fetchAccount, initializeBindings } from 'o1js';
import { canonicalCode, findTransaction, simulate } from '@lumode/premortem-core';
import { keysPath, networks, useNetwork } from './lib.js';

const here = dirname(fileURLToPath(import.meta.url));
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...a);
export const MINA = 1_000_000_000n;
export const FEE = 100_000_000; // 0.1 MINA

export type Outcome = { kind: 'success' } | { kind: 'failed'; codes: string[] } | { kind: 'rejected'; message: string } | { kind: 'timeout' };
export interface Row {
  name: string;
  what: string;
  hash?: string;
  predicted: { status: string; codes: string[]; ms: number };
  actual: Outcome;
  verdictAgree: boolean | null;
  codesAgree: boolean | null;
  note?: string;
}

export async function createHarness(resultsFile: string, title = 'devnet round') {
  const resultsPath = join(here, resultsFile);
  await initializeBindings();
  useNetwork('devnet', true);
  const endpoints = networks.devnet.graphql;
  const keys = JSON.parse(readFileSync(keysPath, 'utf8')) as { deployer: string; zkapp: string; vault?: string };
  const deployerKey = PrivateKey.fromBase58(keys.deployer);
  const deployer = deployerKey.toPublicKey();
  const fresh = () => PrivateKey.random().toPublicKey();
  const results: Record<string, Row> = existsSync(resultsPath) ? JSON.parse(readFileSync(resultsPath, 'utf8')) : {};
  const save = () => writeFileSync(resultsPath, JSON.stringify(results, null, 2));

  // the chain spells indexed codes differently (Account_app_state_0_precondition_unsatisfied): compare in one spelling
  const roots = (codes: string[]) => [...new Set(codes.map((c) => canonicalCode(c).code).filter((c) => c !== 'Cancelled'))].sort();


  /** Fetch accounts that MUST exist (deployer, zkApp). The public nodes sometimes answer "not found" for an account that
   *  exists, so retry a few times and then stop with a clear error instead of building on missing state. */
  const refresh = async (...pks: PublicKey[]) => {
    await waitForEmptyPool(); // build on the nonce the deployer will really have
    for (const pk of pks) {
      for (let attempt = 1; ; attempt++) {
        const r = await fetchAccount({ publicKey: pk }).catch(() => undefined);
        if (r?.account) break;
        if (attempt >= 6) throw new Error(`account ${pk.toBase58()} not returned by the node after ${attempt} tries`);
        log(`account ${pk.toBase58().slice(0, 12)}… not returned (try ${attempt}/6), retrying`);
        await sleep(15_000);
      }
    }
  };

  /** One GraphQL request, trying each endpoint in order; null when none answered. */
  async function gql(query: string): Promise<any | null> {
    for (const url of endpoints) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'user-agent': 'premortem' },
          body: JSON.stringify({ query }),
          signal: AbortSignal.timeout(30_000),
        });
        if (!res.ok) continue;
        const body: any = await res.json();
        if (body.errors?.length) continue;
        return body.data;
      } catch {
        /* try the next endpoint */
      }
    }
    return null;
  }

  /** Hashes of the deployer's commands that are still in the node's pool. null = the node did not answer. */
  async function pooledFromDeployer(): Promise<string[] | null> {
    const d = await gql(`{ pooledZkappCommands(publicKey: "${deployer.toBase58()}") { hash } }`);
    return d ? (d.pooledZkappCommands as { hash: string }[]).map((c) => c.hash) : null;
  }

  /** Before building the next case the previous transaction must be out of the pool, or the pool would reject the next
   *  one for the harness's own doing (same nonce -> Insufficient_replace_fee). Stops the round if it cannot tell. */
  async function waitForEmptyPool(maxMs = 20 * 60_000) {
    const start = Date.now();
    let answered = 0;
    while (Date.now() - start < maxMs) {
      const pool = await pooledFromDeployer();
      if (pool) {
        answered++;
        if (pool.length === 0 && answered >= 2) return; // two clean answers in a row: not one flapping backend's view
        if (pool.length > 0) answered = 0;
      }
      await sleep(20_000);
    }
    throw new Error('the deployer still has commands in the pool (or the node never answered): stopping the round');
  }

  /** Wait until the hash is in a block. Distinguishes "not seen yet" from "seen, then gone". */
  async function awaitChain(hash: string, maxMs: number): Promise<{ codes: string[] | undefined; block?: number } | null> {
    const start = Date.now();
    let seenPending = false;
    while (Date.now() - start < maxMs) {
      try {
        const f = await findTransaction(hash, endpoints);
        if (f.where === 'block') return { codes: f.failedOnChain, block: f.block };
        seenPending = true;
      } catch (e) {
        if ((e as { kind?: string }).kind !== 'not-found') log('lookup error:', (e as Error).message.slice(0, 100));
      }
      await sleep(20_000);
    }
    return seenPending ? { codes: undefined } : null;
  }

  /** A send error is an application-level rejection only if the node said so; 5xx / network errors say nothing. */
  const isExplicitRejection = (msg: string) => /Couldn't send zkApp command|Invalid_|Overflow|precondition|Insufficient_/.test(msg) && !/50[0-9]|Bad Gateway|socket hang up|ECONN|fetch failed/.test(msg);

  async function evaluate(name: string, what: string, tx: Awaited<ReturnType<typeof Mina.transaction>>, note?: string) {
    await waitForEmptyPool();
    const json = tx.toJSON();
    const t0 = Date.now();
    // Retry only node/network errors (the public devnet nodes hiccup); any other error must stop the round.
    // The deployer exists, so a "Fee_payer_not_found" answer is the node's null, not the ledger's verdict: ask again.
    let sim: Awaited<ReturnType<typeof simulate>> | undefined;
    for (let attempt = 1; !sim; attempt++) {
      try {
        const r = await simulate(json, { network: 'devnet' });
        if (r.failures.some((f) => f.code === 'Fee_payer_not_found') && attempt < 6) {
          log(`[${name}] node said the fee payer does not exist (attempt ${attempt}/6), asking again`);
          await sleep(20_000);
          continue;
        }
        sim = r;
      } catch (e) {
        if ((e as { kind?: string }).kind !== 'network' || attempt >= 20) throw e;
        log(`[${name}] simulate network error (attempt ${attempt}/20): ${(e as Error).message.slice(0, 100)}`);
        await sleep(30_000);
      }
    }
    const predicted = { status: sim.status, codes: roots(sim.failures.map((f) => f.code)), ms: Date.now() - t0 };
    log(`[${name}] predicted: ${predicted.status} ${predicted.codes.join(',')}`);

    let hash: string | undefined;
    let sendError: string | undefined;
    try {
      const sent = await tx.send();
      hash = sent.hash;
      log(`[${name}] sent ${hash}`);
    } catch (e) {
      sendError = (e as Error).message.replace(/\s+/g, ' ').slice(0, 240);
      log(`[${name}] send error: ${sendError}`);
    }

    let actual: Outcome;
    if (!hash && sendError && !isExplicitRejection(sendError)) {
      // The send call failed without a verdict (502 ...). The transaction may be in the pool anyway (it was, for the
      // deploy), or the request may have been lost. Look in the pool; if it is not there, send the SAME signed
      // transaction again: it has the same hash, and a pool that already has it says so.
      for (let round = 0; round < 3 && !hash; round++) {
        for (let i = 0; i < 4 && !hash; i++) {
          await sleep(15_000);
          const pool = await pooledFromDeployer();
          if (pool && pool.length === 1) hash = pool[0];
          else if (pool && pool.length > 1) throw new Error(`[${name}] more than one command in the pool: ${pool.join(',')}`);
        }
        if (hash) break;
        try {
          const sent = await tx.send();
          hash = sent.hash;
          log(`[${name}] resend accepted ${hash}`);
        } catch (e) {
          sendError = (e as Error).message.replace(/\s+/g, ' ').slice(0, 240);
          log(`[${name}] resend error: ${sendError}`);
          if (isExplicitRejection(sendError)) break;
        }
      }
    }
    if (!hash && sendError && isExplicitRejection(sendError)) {
      if (/Insufficient_replace_fee/.test(sendError)) throw new Error(`[${name}] pool conflict caused by the harness itself: ${sendError}`);
      actual = { kind: 'rejected', message: sendError };
    } else {
      if (!hash) throw new Error(`[${name}] no verdict from the node and the transaction is not in the pool; stopping to look at it. Last error: ${sendError}`);
      const chain = await awaitChain(hash, 20 * 60_000);
      if (chain?.block !== undefined) actual = chain.codes?.length ? { kind: 'failed', codes: roots(chain.codes) } : { kind: 'success' };
      else actual = { kind: 'timeout' };
    }
    log(`[${name}] actual: ${JSON.stringify(actual)}`);

    let verdictAgree: boolean | null = null;
    let codesAgree: boolean | null = null;
    if (predicted.status !== 'unsupported' && actual.kind !== 'timeout') {
      const predictedFail = predicted.status === 'failed';
      const actualFail = actual.kind === 'failed' || actual.kind === 'rejected';
      verdictAgree = predictedFail === actualFail;
      if (predictedFail && actual.kind === 'failed') codesAgree = JSON.stringify(predicted.codes) === JSON.stringify(actual.codes);
    }
    results[name] = { name, what, hash, predicted, actual, verdictAgree, codesAgree, note };
    save();
    return results[name];
  }

  const wanted = process.env.ONLY?.split(',');
  const todo = (name: string) => (!wanted || wanted.includes(name)) && !results[name];

  function report() {
    const suspects = Object.values(results).filter((r) => r.name.includes('#'));
    const rows = Object.values(results).filter((r) => !r.name.includes('#')); // suspect attempts are listed but not counted
    for (const r of suspects) console.log(`(not counted) ${r.name}: ${r.note}`);
    console.log(`\n=== ${title} ===`);
    for (const r of rows) {
      const act = r.actual.kind === 'failed' ? `failed ${r.actual.codes.join(',')}` : r.actual.kind === 'rejected' ? `rejected: ${r.actual.message.slice(0, 70)}` : r.actual.kind;
      console.log(`${r.verdictAgree === null ? '??' : r.verdictAgree ? 'OK' : 'XX'} ${r.codesAgree === false ? 'codes!' : '      '} ${r.name.padEnd(28)} predicted ${r.predicted.status} ${r.predicted.codes.join(',')} | actual ${act}`);
    }
    const judged = rows.filter((r) => r.verdictAgree !== null);
    console.log(`verdict agreement: ${judged.filter((r) => r.verdictAgree).length}/${judged.length}`);
    const coded = rows.filter((r) => r.codesAgree !== null);
    console.log(`failure codes agreement: ${coded.filter((r) => r.codesAgree).length}/${coded.length}`);
  }

  return { keys, deployerKey, deployer, fresh, results, evaluate, refresh, todo, report, gql, endpoints };
}
