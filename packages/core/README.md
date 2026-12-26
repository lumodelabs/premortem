# @lumode/premortem-core

The engine of [premortem](https://github.com/lumodelabs/premortem): simulate a Mina zkApp transaction against the **real, current state** of mainnet or devnet before you send it, and get a plain-language reason if it would fail.

```ts
import { simulate } from '@lumode/premortem-core';

const result = await simulate(tx.toJSON(), { network: 'devnet' });

if (result.status === 'failed') {
  for (const f of result.failures) console.log(f.title, '-', f.explanation.summary);
}
```

`result.status` is `success`, `failed` or `unsupported`. `unsupported` means premortem cannot judge the transaction; it is never a success. By hash instead of JSON: `simulateByHash(hash, { network })`.

What it checks: every proof against the verification key the account has on chain, then the whole transaction against a copy of the ledger (the same ledger code the network runs, through o1js `3.1.0`) built from the real accounts. **Signatures are not verified** (every key is replaced by a throwaway one), and everything the copy changed is listed in the result.

- Node `>= 22.19.5`. `o1js` is pinned to exactly `3.1.0`.
- `network` is `mainnet`, `devnet`, a GraphQL URL, or `{ graphql: [...] }`. The built-in endpoints are in `config/networks.json` in this package; the devnet one comes from Auro's status page, not official Mina docs.
- Nothing is stored. The transaction lives in memory for the length of the call.

Command line: [`@lumode/premortem`](https://github.com/lumodelabs/premortem/tree/main/packages/cli). AI assistants: [`@lumode/premortem-mcp`](https://github.com/lumodelabs/premortem/tree/main/packages/mcp). Full documentation: https://github.com/lumodelabs/premortem

MIT
