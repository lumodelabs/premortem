// Devnet end-to-end round 2 (Vault, deployed by s6-deploy-vault.ts): a zkApp with events, actions, slot windows, a balance
// precondition and "receive: proof" permissions, plus multi-account-update transactions. For each case: build, ask
// premortem BEFORE sending, send for real, read what the chain did, compare. Method and helpers: devnet-harness.ts.
//
//   npx tsx spikes/s7-devnet-e2e.ts                  # every case not yet in spikes/devnet-e2e-results.json
//   ONLY=bump-ok,deposit-ok npx tsx spikes/s7-devnet-e2e.ts
import { AccountUpdate, Bool, Field, Mina, PrivateKey, UInt32, UInt64, fetchLastBlock } from 'o1js';
import { FEE, MINA, createHarness, log } from './devnet-harness.js';
import { MirrorTarget } from './lib.js';
import { Vault } from './vault.js';

const h = await createHarness('devnet-e2e-results.json', 'devnet end-to-end (Vault)');
const { keys, deployerKey, deployer, fresh, evaluate, refresh, todo, report, endpoints } = h;
if (!keys.vault) throw new Error('no vault key: run spikes/s6-deploy-vault.ts first');
const vaultKey = PrivateKey.fromBase58(keys.vault);
const vaultAddr = vaultKey.toPublicKey();
const app = new Vault(vaultAddr);

const compiled = new Set<string>();
const compile = async (name: string, c: { compile(): Promise<unknown> }) => {
  if (compiled.has(name)) return;
  log(`compiling ${name} (needed for proofs)`);
  await c.compile();
  compiled.add(name);
};
const ready = async (needVault = true) => {
  if (needVault) await compile('Vault', Vault);
  await refresh(deployer, vaultAddr);
};
const slot = async () => Number((await fetchLastBlock(endpoints[0]!)).globalSlotSinceGenesis.toString());
const nonce = () => Number(Mina.getAccount(deployer).nonce.toBigint());
type Build = () => Promise<unknown>;
async function make(build: Build, opts: { fee?: number; nonce?: number; prove?: boolean; beforeSign?: (tx: any) => void } = {}) {
  const tx = await Mina.transaction({ sender: deployer, fee: opts.fee ?? FEE, ...(opts.nonce !== undefined ? { nonce: opts.nonce } : {}) }, build as any);
  if (opts.prove !== false) await tx.prove();
  opts.beforeSign?.(tx);
  tx.sign([deployerKey]);
  return tx;
}
const pay = (amount: bigint) => async () => {
  const au = AccountUpdate.createSigned(deployer);
  au.send({ to: fresh(), amount: UInt64.from(amount) });
  AccountUpdate.fundNewAccount(deployer);
};

// ---- money in and out of a contract that insists on proofs ---------------------------------------------------------

if (todo('deposit-ok')) {
  await ready();
  const tx = await make(async () => app.deposit(UInt64.from(4n * MINA)));
  await evaluate('deposit-ok', 'deposit() moves 4 MINA into the vault with a proof (receive: proof)', tx);
}

if (todo('plain-payment-to-vault')) {
  await ready(false);
  const tx = await make(async () => {
    const au = AccountUpdate.createSigned(deployer);
    au.send({ to: vaultAddr, amount: UInt64.from(1n * MINA) });
  }, { prove: false });
  await evaluate('plain-payment-to-vault', 'a plain payment to a contract whose receive permission is proof', tx);
}

if (todo('withdraw-ok')) {
  await ready();
  const tx = await make(async () => app.withdraw(UInt64.from(1n * MINA)));
  await evaluate('withdraw-ok', 'withdraw() 1 MINA, the vault holds more', tx);
}

if (todo('withdraw-too-much')) {
  await ready();
  const tx = await make(async () => app.withdraw(UInt64.from(500n * MINA)));
  await evaluate('withdraw-too-much', 'withdraw() 500 MINA: balance precondition on the zkApp account fails', tx);
}

// ---- events, actions, state races -----------------------------------------------------------------------------------

if (todo('bump-ok')) {
  await ready();
  const tx = await make(async () => app.bump());
  await evaluate('bump-ok', 'bump(): counter + 1, one event, one action', tx);
}

if (todo('bump-stale-state')) {
  await ready();
  const n = nonce();
  // two users build against the same state; the second one's fee payer nonce is the one it will have after the first
  const stale = await make(async () => app.bump(), { nonce: n + 1 });
  const mover = await make(async () => app.bump(), { nonce: n });
  await evaluate('bump-mover', 'setup: the first of two concurrent bump() calls lands', mover);
  await ready();
  await evaluate('bump-stale-state', 'the second concurrent bump(): its counter precondition is now stale (fee payer nonce is current)', stale);
}

if (todo('action-state-random')) {
  await ready();
  const tx = await make(async () => app.bumpAt(Field.random()));
  await evaluate('action-state-random', 'bumpAt() with an action state the account never had', tx);
}

if (todo('action-state-current')) {
  await ready();
  const current = Mina.getAccount(vaultAddr).zkapp!.actionState[0]!; // what getAndRequireEquals() uses
  const tx = await make(async () => app.bumpAt(current));
  await evaluate('action-state-current', 'bumpAt() with the account\'s current action state', tx);
}

// ---- time ---------------------------------------------------------------------------------------------------------------

const window = async (from: number, to: number) => [UInt32.from(Math.max(0, from)), UInt32.from(to)] as const;

if (todo('window-ok')) {
  await ready();
  const now = await slot();
  const [a, b] = await window(now - 200, now + 3000);
  const tx = await make(async () => app.inWindow(a, b));
  await evaluate('window-ok', `inWindow(): slot ${now} is inside the window`, tx);
}

if (todo('window-expired')) {
  await ready();
  const now = await slot();
  const [a, b] = await window(now - 3000, now - 1000);
  const tx = await make(async () => app.inWindow(a, b));
  await evaluate('window-expired', `inWindow(): the window ended 1000 slots ago (now ${now})`, tx);
}

if (todo('window-future')) {
  await ready();
  const now = await slot();
  const [a, b] = await window(now + 5000, now + 6000);
  const tx = await make(async () => app.inWindow(a, b));
  await evaluate('window-future', `inWindow(): the window starts 5000 slots from now (now ${now})`, tx);
}

if (todo('valid-while-ok')) {
  await ready();
  const now = await slot();
  const [a, b] = await window(now - 200, now + 3000);
  const tx = await make(async () => app.validWhileWindow(a, b));
  await evaluate('valid-while-ok', `validWhile window around slot ${now}`, tx);
}

if (todo('valid-while-expired')) {
  await ready();
  const now = await slot();
  const [a, b] = await window(now - 3000, now - 1000);
  const tx = await make(async () => app.validWhileWindow(a, b));
  await evaluate('valid-while-expired', `validWhile window that ended 1000 slots ago (now ${now})`, tx);
}

if (todo('fee-payer-valid-until-expired')) {
  await ready(false);
  const tx = await make(pay(MINA), { prove: false, beforeSign: (t) => (t.transaction.feePayer.body.validUntil = UInt32.from(1)) });
  await evaluate('fee-payer-valid-until-expired', 'fee payer validUntil = slot 1, long past', tx);
}

// ---- verification key, account preconditions, delegation ------------------------------------------------------------

if (todo('wrong-verification-key')) {
  await compile('MirrorTarget', MirrorTarget);
  await refresh(deployer, vaultAddr);
  const other = new MirrorTarget(vaultAddr); // a proof made by a different contract, aimed at the Vault's address
  const tx = await make(async () => other.update(Field(5)));
  await evaluate('wrong-verification-key', 'a MirrorTarget proof sent to the Vault address: verification key hash differs', tx);
}

if (todo('is-new-wrong')) {
  await ready(false);
  const tx = await make(async () => {
    const au = AccountUpdate.createSigned(deployer);
    au.account.isNew.requireEquals(Bool(true));
  }, { prove: false });
  await evaluate('is-new-wrong', 'isNew precondition on an account that already exists', tx);
}

if (todo('balance-precondition-wrong')) {
  await ready(false);
  const tx = await make(async () => {
    const au = AccountUpdate.createSigned(deployer);
    au.account.balance.requireBetween(UInt64.from(1_000_000n * MINA), UInt64.MAXINT());
  }, { prove: false });
  await evaluate('balance-precondition-wrong', 'balance precondition: at least 1,000,000 MINA', tx);
}

if (todo('delegate-ok')) {
  await ready(false);
  const tx = await make(async () => {
    const au = AccountUpdate.createSigned(deployer);
    au.account.delegate.set(fresh());
  }, { prove: false });
  await evaluate('delegate-ok', 'change the delegate by signature (default permission)', tx);
}

// ---- several account updates in one transaction -----------------------------------------------------------------------

if (todo('multi-au-ok')) {
  await ready();
  const tx = await make(async () => {
    for (let i = 0; i < 3; i++) await pay(MINA / 2n)();
    await app.bump();
  });
  await evaluate('multi-au-ok', 'three payments to new accounts (creation fees paid) and a bump(): 8+ account updates', tx);
}

if (todo('multi-au-fails-in-the-middle')) {
  await ready();
  const tx = await make(async () => {
    await pay(MINA / 2n)();
    const bad = AccountUpdate.createSigned(deployer);
    bad.send({ to: vaultAddr, amount: UInt64.from(MINA) }); // refused: the vault only takes deposits through deposit()
    await app.bump();
  });
  await evaluate('multi-au-fails-in-the-middle', 'a good payment, then a plain payment to the vault (refused), then bump()', tx);
}

report();
process.exit(0);
