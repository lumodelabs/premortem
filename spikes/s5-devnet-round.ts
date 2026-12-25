// Devnet round 1 (MirrorTarget): see devnet-harness.ts for the method.
//
//   npx tsx spikes/s5-devnet-round.ts            # run every case not yet in spikes/devnet-results.json
//   ONLY=transfer-ok npx tsx spikes/s5-devnet-round.ts
import { AccountUpdate, Bool, Field, Mina, Permissions, PrivateKey, UInt64 } from 'o1js';
import { FEE, MINA, createHarness, log } from './devnet-harness.js';
import { MirrorTarget } from './lib.js';

const { keys, deployerKey, deployer, fresh, evaluate, refresh, todo, report } = await createHarness('devnet-results.json');
const zkappKey = PrivateKey.fromBase58(keys.zkapp);
const zkappAddr = zkappKey.toPublicKey();

let compiled = false;
const ensureCompiled = async () => {
  if (compiled) return;
  log('compiling MirrorTarget (needed for proofs)');
  await MirrorTarget.compile();
  compiled = true;
};

// ---- cases -------------------------------------------------------------------------------------------------------

if (todo('transfer-ok')) {
  await refresh(deployer);
  const tx = await Mina.transaction({ sender: deployer, fee: FEE }, async () => {
    const au = AccountUpdate.createSigned(deployer);
    au.send({ to: fresh(), amount: UInt64.from(1n * MINA) });
    AccountUpdate.fundNewAccount(deployer);
  });
  tx.sign([deployerKey]);
  await evaluate('transfer-ok', 'send 1 MINA to a new account, creation fee paid', tx);
}

if (todo('transfer-no-creation-fee')) {
  await refresh(deployer);
  const tx = await Mina.transaction({ sender: deployer, fee: FEE }, async () => {
    const au = AccountUpdate.createSigned(deployer);
    au.send({ to: fresh(), amount: UInt64.from(1n * MINA) });
  });
  tx.sign([deployerKey]);
  await evaluate('transfer-no-creation-fee', 'send 1 MINA to a new account, creation fee NOT paid', tx);
}

if (todo('transfer-overdraft')) {
  await refresh(deployer);
  const tx = await Mina.transaction({ sender: deployer, fee: FEE }, async () => {
    const au = AccountUpdate.createSigned(deployer);
    au.send({ to: fresh(), amount: UInt64.from(1000n * MINA) });
    AccountUpdate.fundNewAccount(deployer);
  });
  tx.sign([deployerKey]);
  await evaluate('transfer-overdraft', 'send 1000 MINA from an account that holds about 47', tx);
}

if (todo('fund-zkapp')) {
  await refresh(deployer, zkappAddr);
  const tx = await Mina.transaction({ sender: deployer, fee: FEE }, async () => {
    const au = AccountUpdate.createSigned(deployer);
    au.send({ to: zkappAddr, amount: UInt64.from(2n * MINA) });
  });
  tx.sign([deployerKey]);
  await evaluate('fund-zkapp', 'send 2 MINA to the deployed zkApp (setup for the permission cases)', tx);
}

const editState = (value: number, precondition?: number) => async () => {
  const au = AccountUpdate.createSigned(zkappAddr);
  au.body.update.appState[0] = { isSome: Bool(true), value: Field(value) };
  if (precondition !== undefined) au.body.preconditions.account.state[0] = { isSome: Bool(true), value: Field(precondition) };
};

if (todo('state-edit-signature-ok')) {
  await refresh(deployer, zkappAddr);
  const tx = await Mina.transaction({ sender: deployer, fee: FEE }, editState(77));
  tx.sign([deployerKey, zkappKey]);
  await evaluate('state-edit-signature-ok', 'edit zkApp state by signature (editState allows proof or signature)', tx);
}

if (todo('state-precondition-wrong')) {
  await refresh(deployer, zkappAddr);
  const tx = await Mina.transaction({ sender: deployer, fee: FEE }, editState(88, 999));
  tx.sign([deployerKey, zkappKey]);
  await evaluate('state-precondition-wrong', 'edit zkApp state with an appState[0] precondition that does not hold', tx);
}

if (todo('zkapp-send-by-signature')) {
  await refresh(deployer, zkappAddr);
  const tx = await Mina.transaction({ sender: deployer, fee: FEE }, async () => {
    const au = AccountUpdate.createSigned(zkappAddr);
    au.send({ to: fresh(), amount: UInt64.from(MINA / 2n) });
    AccountUpdate.fundNewAccount(deployer);
  });
  tx.sign([deployerKey, zkappKey]);
  await evaluate('zkapp-send-by-signature', 'zkApp sends MINA with a signature, but its send permission requires a proof', tx);
}

if (todo('set-permissions-denied')) {
  await refresh(deployer, zkappAddr);
  const tx = await Mina.transaction({ sender: deployer, fee: FEE }, async () => {
    const au = AccountUpdate.createSigned(zkappAddr);
    au.account.permissions.set(Permissions.default());
  });
  tx.sign([deployerKey, zkappKey]);
  await evaluate('set-permissions-denied', 'change permissions of a zkApp whose setPermissions is impossible', tx);
}

if (todo('proof-update-ok')) {
  await ensureCompiled();
  await refresh(deployer, zkappAddr);
  const app = new MirrorTarget(zkappAddr);
  const tx = await Mina.transaction({ sender: deployer, fee: FEE }, async () => {
    await app.update(Field(55));
  });
  await tx.prove();
  tx.sign([deployerKey]);
  await evaluate('proof-update-ok', 'call MirrorTarget.update with a real proof', tx, 'proof is valid; premortem never verifies proofs');
}

if (todo('proof-update-stale-state')) {
  await ensureCompiled();
  await refresh(deployer, zkappAddr);
  const app = new MirrorTarget(zkappAddr);
  const n = Number(Mina.getAccount(deployer).nonce.toBigint());
  // Build and prove against the current state, with the nonce the deployer will have AFTER the mover below,
  // so that only the appState precondition is stale (not the fee payer nonce).
  const stale = await Mina.transaction({ sender: deployer, fee: FEE, nonce: n + 1 }, async () => {
    await app.update(Field(66));
  });
  await stale.prove();
  stale.sign([deployerKey]);
  // ... then somebody else changes the state before it is sent
  const mover = await Mina.transaction({ sender: deployer, fee: FEE, nonce: n }, editState(99));
  mover.sign([deployerKey, zkappKey]);
  await evaluate('state-mover', 'setup: another transaction changes appState[0] to 99', mover);
  await refresh(deployer, zkappAddr);
  await evaluate('proof-update-stale-state', 'proof tx built before the state moved on (fee payer nonce is current)', stale);
}

if (todo('stale-nonce')) {
  await refresh(deployer);
  const acct = Mina.getAccount(deployer);
  const tx = await Mina.transaction({ sender: deployer, fee: FEE, nonce: Number(acct.nonce.toBigint()) - 1 }, async () => {
    const au = AccountUpdate.createSigned(deployer);
    au.send({ to: fresh(), amount: UInt64.from(MINA) });
    AccountUpdate.fundNewAccount(deployer);
  });
  tx.sign([deployerKey]);
  await evaluate('stale-nonce', 'fee payer nonce one lower than the account nonce', tx);
}

if (todo('fee-below-minimum')) {
  await refresh(deployer);
  const tx = await Mina.transaction({ sender: deployer, fee: 100 }, async () => {
    const au = AccountUpdate.createSigned(deployer);
    au.send({ to: fresh(), amount: UInt64.from(MINA) });
    AccountUpdate.fundNewAccount(deployer);
  });
  tx.sign([deployerKey]);
  await evaluate('fee-below-minimum', 'fee of 100 nanomina, below the pool minimum (a pool rule, not a ledger rule)', tx, 'pool admission rule, outside the ledger');
}

// The threshold itself: premortem says 1_000_000 nanomina (0.001 MINA). Test both sides of it against the real node.
for (const [name, fee] of [['fee-just-below-minimum', 999_999], ['fee-at-minimum', 1_000_000]] as const) {
  if (!todo(name)) continue;
  await refresh(deployer);
  const tx = await Mina.transaction({ sender: deployer, fee }, async () => {
    const au = AccountUpdate.createSigned(deployer);
    au.send({ to: fresh(), amount: UInt64.from(MINA) });
    AccountUpdate.fundNewAccount(deployer);
  });
  tx.sign([deployerKey]);
  await evaluate(name, `fee of ${fee} nanomina, ${fee < 1_000_000 ? 'one nanomina below' : 'exactly at'} the assumed pool minimum`, tx, 'pool admission rule, outside the ledger');
}

report();
