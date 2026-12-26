// Real proofs against the real devnet verification keys. Builds proved transactions for the deployed
// MirrorTarget, asks premortem about them (read-only: nothing is sent) and prints what it says about the proofs.
import { readFileSync } from 'node:fs';
import { Field, Mina, PrivateKey, PublicKey, fetchAccount, initializeBindings } from 'o1js';
import { simulate } from '@lumode/premortem-core';
import { MirrorTarget, keysPath, networks } from './lib.js';

await initializeBindings();
Mina.setActiveInstance(Mina.Network({ networkId: 'testnet', mina: networks.devnet.graphql[0]! }));
const keys = JSON.parse(readFileSync(keysPath, 'utf8')) as { deployer: string; zkapp: string };
const userKey = PrivateKey.fromBase58(keys.deployer);
const user = userKey.toPublicKey();
const zkapp = new MirrorTarget(PrivateKey.fromBase58(keys.zkapp).toPublicKey());
await MirrorTarget.compile();

await fetchAccount({ publicKey: user });
await fetchAccount({ publicKey: zkapp.address });
const tx = await Mina.transaction({ sender: user, fee: 100_000_000 }, async () => {
  await zkapp.update(Field(901));
});
await tx.prove();
tx.sign([userKey]);
const json = JSON.parse(tx.toJSON());

const show = async (name: string, t: object, network: any = 'devnet') => {
  const r = await simulate(t, { network });
  console.log(`\n${name}: ${r.status}  failures=${JSON.stringify(r.failures.map((f) => f.code))}  ${r.meta.durationMs} ms`);
  console.log('  proofs:', JSON.stringify(r.proofs));
};
await show('as proved, devnet', json);
await show('as proved, custom endpoint (both ids tried)', json, { graphql: networks.devnet.graphql });
const tampered = structuredClone(json);
tampered.accountUpdates.find((a: any) => a.body.authorizationKind.isProved).body.update.appState[0] = '902';
await show('changed after proving', tampered);
await show('as proved, but checked as mainnet', json, 'mainnet');

// The case round 2 on devnet missed: a MirrorTarget proof aimed at the Vault's address (the Vault has another key).
const vaultAddr = PublicKey.fromBase58('B62qkaaiBmzv65qQw3Pmp8MWBFS9wruNH2NcokYBEAfiQ6xRrFwEjdE');
await fetchAccount({ publicKey: vaultAddr });
const other = new MirrorTarget(vaultAddr);
const wrong = await Mina.transaction({ sender: user, fee: 100_000_000 }, async () => {
  await other.update(Field(5));
});
await wrong.prove();
wrong.sign([userKey]);
await show('wrong verification key (MirrorTarget proof at the Vault address)', JSON.parse(wrong.toJSON()));
