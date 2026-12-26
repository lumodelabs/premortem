import { beforeAll, describe, expect, it } from 'vitest';
import { Field, Mina, ZkProgram } from 'o1js';
import { checkProofs } from '../src/proofs.js';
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
});
