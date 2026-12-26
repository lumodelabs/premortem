import { beforeAll, describe, expect, it } from 'vitest';
import { Field, Mina, ZkProgram } from 'o1js';
import { checkProofs, twice } from '../src/proofs.js';
import { type World, buildPayment, buildUpdate, createWorld } from './scenarios.js';

let w: World;
let accounts: Map<string, any>;
let otherVk: { data: string; hash: any };
beforeAll(async () => {
  w = await createWorld();
  accounts = new Map([[`${w.Z.toBase58()}:wSHV2S4qX9jFsLjQo8r1BsMLH2ZRKsZx6EJd1sbozGPieEC4Jf`, await w.onSource(() => Mina.getAccount(w.Z))]]);
  const Other = ZkProgram({ name: 'other', methods: { run: { privateInputs: [], async method() { Field(1).assertEquals(1); } } } });
  otherVk = (await Other.compile()).verificationKey;
});

const TESTNET = ['testnet'];
const real = (): any => accounts.get([...accounts.keys()][0]!);

describe('checkProofs', () => {
  it('a proof made for this account update verifies against the key on chain', async () => {
    const tx = await buildUpdate(w, 99);
    const checks = await checkProofs(tx, accounts, TESTNET);
    expect(checks).toEqual([{ accountUpdate: 0, publicKey: w.Z.toBase58(), result: 'valid', networkId: 'testnet' }]);
  });

  it('the network id is part of what the proof commits to', async () => {
    const tx = await buildUpdate(w, 99);
    expect((await checkProofs(tx, accounts, ['mainnet']))[0]?.result).toBe('invalid');
    expect((await checkProofs(tx, accounts, ['mainnet', 'testnet']))[0]).toMatchObject({ result: 'valid', networkId: 'testnet' });
  });

  it('changing the account update after it was proved makes the proof invalid', async () => {
    const tx = await buildUpdate(w, 99);
    const au = tx.accountUpdates.find((a: any) => a.body.authorizationKind.isProved);
    au.body.update.appState[0] = '100';
    expect((await checkProofs(tx, accounts, TESTNET))[0]?.result).toBe('invalid');
  });

  it('a proof checked against another contract\'s verification key is invalid', async () => {
    const tx = await buildUpdate(w, 99);
    const a = real();
    const swapped = new Map(accounts).set([...accounts.keys()][0]!, { ...a, zkapp: { ...a.zkapp, verificationKey: otherVk } });
    expect((await checkProofs(tx, swapped, TESTNET))[0]?.result).toBe('invalid');
  });

  it('an account without a verification key has nothing to verify against', async () => {
    const tx = await buildUpdate(w, 99);
    const a = real();
    const bare = new Map(accounts).set([...accounts.keys()][0]!, { ...a, zkapp: { ...a.zkapp, verificationKey: undefined } });
    expect((await checkProofs(tx, bare, TESTNET))[0]?.result).toBe('no-verification-key');
  });

  it('a proved update without a proof is reported as missing', async () => {
    const tx = await buildUpdate(w, 99);
    tx.accountUpdates.find((a: any) => a.body.authorizationKind.isProved).authorization.proof = null;
    expect((await checkProofs(tx, accounts, TESTNET))[0]?.result).toBe('missing');
  });

  it('a transaction with no proofs has nothing to check', async () => {
    expect(await checkProofs(await buildPayment(w), accounts, TESTNET)).toEqual([]);
  });

  it('puts the active o1js instance back', async () => {
    const before = Mina.activeInstance;
    await checkProofs(await buildUpdate(w, 99), accounts, TESTNET);
    expect(Mina.activeInstance).toBe(before);
  });

  it('a proof of a transaction a block already holds is "stale-key", not "invalid", when the key changed since', async () => {
    const tx = await buildUpdate(w, 99);
    const a = real();
    const swapped = new Map(accounts).set([...accounts.keys()][0]!, { ...a, zkapp: { ...a.zkapp, verificationKey: otherVk } });
    expect((await checkProofs(tx, swapped, TESTNET, true))[0]?.result).toBe('stale-key');
    expect((await checkProofs(tx, accounts, TESTNET, true))[0]?.result).toBe('valid');
  });

  it('checks a proof against the key an earlier update of the same transaction sets (deploy, then call)', async () => {
    const tx = await buildUpdate(w, 99);
    const proved = tx.accountUpdates.find((a: any) => a.body.authorizationKind.isProved);
    const vk = real().zkapp.verificationKey;
    const deploy = structuredClone(proved);
    deploy.authorization = { proof: null, signature: null };
    deploy.body.authorizationKind = { isSigned: false, isProved: false, verificationKeyHash: deploy.body.authorizationKind.verificationKeyHash };
    deploy.body.update.appState = deploy.body.update.appState.map(() => null);
    deploy.body.update.verificationKey = { data: vk.data, hash: vk.hash.toString() };
    tx.accountUpdates.unshift(deploy);
    const bare = new Map(accounts).set([...accounts.keys()][0]!, { ...real(), zkapp: { ...real().zkapp, verificationKey: undefined } });
    expect((await checkProofs(tx, bare, TESTNET))[0]).toMatchObject({ accountUpdate: 1, result: 'valid' });
    // without that earlier update there is nothing to check against
    tx.accountUpdates.shift();
    expect((await checkProofs(tx, bare, TESTNET))[0]?.result).toBe('no-verification-key');
  });
});

describe('twice', () => {
  const seq = (...outcomes: (boolean | 'throw')[]) => {
    let n = 0;
    return async () => {
      const o = outcomes[n++];
      if (o === 'throw') throw new Error('one-off');
      return o === true;
    };
  };
  it('passes when the first try passes', async () => expect(await twice(seq(true))).toBe(true));
  it('passes when only the first try failed or threw (a one-off in the verifier)', async () => {
    expect(await twice(seq(false, true))).toBe(true);
    expect(await twice(seq('throw', true))).toBe(true);
  });
  it('reports invalid only after two failures, however they fail', async () => {
    expect(await twice(seq(false, false))).toBe(false);
    expect(await twice(seq('throw', 'throw'))).toBe(false);
    expect(await twice(seq(false, 'throw'))).toBe(false);
  });
});
