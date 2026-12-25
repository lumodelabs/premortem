// Deploys the Vault zkApp to devnet with the existing throwaway deployer (spikes/.keys/devnet.json).
// Resumable. Adds a `vault` key to the (gitignored) keys file the first time. Never prints private keys.
//   npx tsx spikes/s6-deploy-vault.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { AccountUpdate, Mina, PrivateKey, fetchAccount, initializeBindings } from 'o1js';
import { keysPath, useNetwork } from './lib.js';
import { Vault } from './vault.js';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...a);

await initializeBindings();
useNetwork('devnet', true);
const keys = JSON.parse(readFileSync(keysPath, 'utf8')) as { deployer: string; zkapp: string; vault?: string };
if (!keys.vault) {
  keys.vault = PrivateKey.random().toBase58();
  writeFileSync(keysPath, JSON.stringify(keys, null, 2), { mode: 0o600 });
  log('generated a throwaway key for the vault');
}
const deployerKey = PrivateKey.fromBase58(keys.deployer);
const vaultKey = PrivateKey.fromBase58(keys.vault);
const deployer = deployerKey.toPublicKey();
const vaultAddr = vaultKey.toPublicKey();
log('vault address:', vaultAddr.toBase58());

const d = await fetchAccount({ publicKey: deployer });
if (!d.account) throw new Error('deployer not found (node error or unfunded); not deploying');
log('deployer balance (nanomina):', d.account.balance.toString());

const existing = await fetchAccount({ publicKey: vaultAddr }).catch(() => ({ account: undefined }));
if (existing.account) {
  log('vault already deployed');
} else {
  log('compiling Vault (about a minute)');
  await Vault.compile();
  const app = new Vault(vaultAddr);
  const tx = await Mina.transaction({ sender: deployer, fee: 200_000_000 }, async () => {
    AccountUpdate.fundNewAccount(deployer);
    await app.deploy();
  });
  await tx.prove();
  const sent = await tx.sign([deployerKey, vaultKey]).send();
  log('sent deploy tx:', sent.hash);
  for (let i = 1; i <= 60; i++) {
    await sleep(30_000);
    const r = await fetchAccount({ publicKey: vaultAddr }).catch(() => ({ account: undefined }));
    if (r.account) break;
    log(`waiting for inclusion (${i}/60)`);
  }
}
const f = await fetchAccount({ publicKey: vaultAddr });
if (!f.account) throw new Error('vault not on chain yet; run this script again to keep waiting');
log('DONE. counter:', f.account.zkapp?.appState[0]?.toString(), 'balance:', f.account.balance.toString());
process.exit(0);
