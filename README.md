<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="packages/web/public/logo/premortem-wordmark-dark.svg">
  <img src="packages/web/public/logo/premortem-wordmark.svg" alt="premortem" width="380">
</picture>

### Will it survive on-chain?

Simulate a Mina zkApp transaction against **real chain state** before you send it.<br>
When it would fail, premortem tells you where, why, and what to change.

[Quick start](#quick-start) · [How it works](#how-it-works) · [What it does not check](#what-it-does-not-check) · [How accurate is it](#how-accurate-is-it) · [Brand](#brand)

</div>

<br>

<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/failed-dark.png">
  <img src="docs/images/failed-light.png" alt="premortem showing a transaction that dies at update #1 because appState[0] is 55 on the chain and the transaction expects 11" width="520">
</picture>
</div>

<br>

A Mina transaction that fails costs you a fee, and the error you get back is a code from the ledger. premortem runs your `tx.toJSON()` against the current state of mainnet or devnet **before** you send it, and answers in plain language: which account update dies, which field, what your transaction expected, what the chain has. Think Tenderly's simulator, for Mina.

- **Real state.** Accounts are fetched from a node, not guessed.
- **The real ledger.** The transaction is applied by the same ledger code the network runs (through o1js), not by a re-implementation.
- **An answer you can act on.** Expected vs actual, the likely cause, the fix. 48 failure codes have an explanation.
- **Proofs are checked.** Each proof is verified against the verification key the account has on chain, on the transaction exactly as you sent it. A proof made for another contract, another network, or changed after proving fails with `Invalid_proof`.
- **Honest about shortcuts.** Everything premortem changed on its copy of the ledger, and everything it assumed, is listed in the result.
- **Nothing stored.** Your transaction lives in memory for the length of the request.

## Quick start

You need Node `>= 22.19.5`.

### Command line

```sh
npx @lumode/premortem check tx.json --network devnet
npx @lumode/premortem check --hash 5Jtg… --network mainnet   # a pending or recent transaction, by its hash
```

Or install it once: `npm i -g @lumode/premortem`, then run `premortem check …`.

Exit code `0` it would succeed, `1` it would fail, `2` tool error or no verdict. In CI treat `2` like `1`. More in [`packages/cli`](packages/cli/README.md).

### Web

The web app is live at **https://premortem.lumode.io** (`/` is the front page, `/app` is the app). To run it yourself, from a clone (`pnpm install && pnpm --filter @premortem/web dev`). `/` is the front page and `/app` is the app.

Paste what `tx.toJSON()` gives you, drop a `.json` file, or paste a transaction hash. Press `⌘ Enter` to simulate. A custom GraphQL endpoint is off outside development unless `PREMORTEM_ALLOW_CUSTOM_URL=1` is set.

### From an AI assistant (MCP)

```sh
claude mcp add premortem -- npx -y @lumode/premortem-mcp
```

Then ask: *"Why would this transaction fail on devnet?"* Three read-only tools: `simulate_transaction`, `explain_failure`, `get_transaction`. See [`packages/mcp`](packages/mcp/README.md).

### As a library

```sh
npm i @lumode/premortem-core
```

```ts
import { simulate } from '@lumode/premortem-core';

const result = await simulate(tx.toJSON(), { network: 'devnet' });
if (result.status === 'failed') console.log(result.failures[0].explanation.summary);
```

`result.status` is `success`, `failed` or `unsupported`. `unsupported` means premortem cannot judge the transaction. It is never a success.

## How it works

```
parse → fetch → mirror → pre-flight → apply → explain → diff
```

1. **Fetch** the accounts the transaction touches and the network state from a node.
2. **Mirror** them into a scratch o1js `LocalBlockchain`. The ledger verifies signatures, so every real public key in the transaction is swapped for a throwaway key premortem controls, and the transaction is re-signed.
3. **Pre-flight** checks what a mirror cannot reproduce: nonces, action state, `provedState`, receipt chain hash, and the pool's minimum fee.
4. **Apply** the transaction with the real ledger code and collect the failures.
5. **Explain** each failure, put the root cause first and group the `Cancelled` updates under it, and map the throwaway keys back to your real ones.

Packages:

| Package | What |
|---|---|
| [`@lumode/premortem-core`](packages/core) | `simulate()` and the whole pipeline |
| [`@lumode/premortem`](packages/cli) | the `premortem` command |
| [`@premortem/web`](packages/web) | the web app (Next.js; o1js runs on the server only) |
| [`@lumode/premortem-mcp`](packages/mcp) | the MCP server |

## What it does not check

premortem says this in every result, and so does this page.

- **Signatures are not verified.** Every key is aliased and the transaction is re-signed, so a wrong signature is not caught. Proofs are checked against the verification key on chain. One whose account has no key there yet is reported as not checked.
- **The pool is not the ledger.** A node's pool refuses some transactions before any block. Two of its rules are modelled (nonce and minimum fee); the others are not.
- **A hash that is already in a block is replayed against today's state.** It fails for reasons that come from having been applied, and the result says so.
- **Hashes reach back about 14 hours** (the node's pool and the blocks it still holds). For anything older, paste the JSON.
- **Some transactions get no verdict.** For example a custom token whose owner is not part of the transaction.
- **The devnet endpoint comes from Auro's status page**, not from official Mina docs. The mainnet endpoint is unconfirmed in official docs. Both live in [`packages/core/config/networks.json`](packages/core/config/networks.json).

## How accurate is it

- **Against the ledger:** 1000 generated scenarios, premortem agrees with the ledger on the verdict in **1000/1000** and on the root failure codes in **998/1000**. This measures premortem's own pipeline, not real traffic. [Report](docs/CONFORMANCE.md).
- **Against a real chain:** on devnet, 15 cases on a small zkApp and 21 on a richer one (a vault with reducer, events and permissions). The verdict matched the chain in 15/15 and 20/21. The one miss was a proof made for another contract; premortem now catches it (checked afterwards against devnet, not re-sent). [Run notes](docs/DEVNET.md).
- **Not measured:** agreement on real mainnet transactions. That needs the account state at the moment each transaction was sent, which is not available.

## Brand

premortem is black, white and one red. **Red means "it dies here" and nothing else.** The mark is a pulse that goes flat: a heartbeat line, and the red stroke where it stops.

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="packages/web/public/logo/premortem-wordmark-dark.svg">
    <img src="packages/web/public/logo/premortem-wordmark.svg" alt="premortem wordmark" height="34">
  </picture>
  &nbsp;&nbsp;&nbsp;
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="packages/web/public/logo/premortem-symbol-dark.svg">
    <img src="packages/web/public/logo/premortem-symbol.svg" alt="premortem symbol" width="48">
  </picture>
</p>

| File in `packages/web/public/logo/` | Use |
|---|---|
| `premortem-wordmark.svg`, `-dark.svg` | The wordmark on light and on dark backgrounds |
| `premortem-wordmark-small.svg`, `-small-dark.svg` | The wordmark under 200 px wide |
| `premortem-symbol.svg`, `-dark.svg` | The square symbol (app icon, avatars) |
| `premortem-symbol-bare.svg` | The pulse alone, no tile. Dark ink: light backgrounds only |

| Colour | Light | Dark | Means |
|---|---|---|---|
| Ink | `#111111` | `#f5f5f4` | Text, the line, the main button |
| Page | `#ffffff` | `#111111` | Background |
| Panel | `#f4f4f3` | `#1e1e1d` | Cards and inputs |
| Dead | `#cf2320` | `#ff6459` | A step that failed. Nothing else is red. |
| Alive | `#1d6b45` | `#74cf9f` | A step that passed |
| Unsure | `#855200` | `#e9c06a` | A warning or "no verdict". Never green. |

Type is [Geist](https://vercel.com/font) and Geist Mono. The UI is built with Tailwind v4; the tokens are in [`packages/web/app/globals.css`](packages/web/app/globals.css). Every status shows an icon and a word, never colour alone. Motion respects `prefers-reduced-motion`.

premortem is an independent project. It does not use Mina's logo or colours.

## Development

```sh
pnpm install
pnpm build
pnpm test         # offline, about 45 s: it compiles a zkApp and builds proofs
pnpm typecheck
pnpm build
PREMORTEM_NETWORK_TESTS=1 pnpm test   # also runs the live mainnet tests
```

o1js is pinned to exactly `3.1.0`. Bumping it means re-running the conformance report. In development the web app also serves `/preview?state=failed&theme=dark`, which shows every screen on fixtures.

More: [PRD](docs/PRD.md) · [Conformance report](docs/CONFORMANCE.md) · [Devnet runs](docs/DEVNET.md) · [UI brief](docs/ui-design-brief.md)

## License

[MIT](LICENSE) © 2026 Lumode Labs
