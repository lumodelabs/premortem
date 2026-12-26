# Devnet end-to-end run

Date: 2026-12-18. Method: deploy a small zkApp to devnet, build each transaction, run `simulate()` **before** sending, send it for real, wait until the chain included it (or the node refused it), then compare. Harness: `spikes/s5-devnet-round.ts`; raw records (public hashes only): `spikes/devnet-results.json`; deploy: `spikes/s2-deploy-devnet.ts`.

## Result

**Verdict agreement 15/15. Failure-code agreement 6/6** (cases where the chain reported ledger codes).

| Case | premortem predicted | Chain did |
|---|---|---|
| transfer-ok | success | success |
| transfer-no-creation-fee | `Invalid_fee_excess` | `Invalid_fee_excess` |
| transfer-overdraft | `Overflow` | `Overflow` |
| fund-zkapp | success | success |
| state-edit-signature-ok | success | success |
| state-precondition-wrong | `Account_app_state_precondition_unsatisfied` | same (field 0) |
| zkapp-send-by-signature | `Update_not_permitted_balance` | same |
| set-permissions-denied | `Update_not_permitted_permissions` | same |
| proof-update-ok (real proof) | success | success |
| state-mover | success | success |
| proof-update-stale-state (real proof) | `Account_app_state_precondition_unsatisfied` | same |
| stale-nonce | `Account_nonce_precondition_unsatisfied` | pool refused (`Invalid_nonce`) |
| fee-below-minimum (100 nanomina) | `Fee_below_pool_minimum` | pool refused ("Insufficient fee") |
| fee-just-below-minimum (999,999) | `Fee_below_pool_minimum` | pool refused ("Insufficient fee") |
| fee-at-minimum (1,000,000) | success | success |

## How to read it

- **15 cases, 6 distinct ledger codes** (of 46 known). This is a sanity check on real data, not the PRD's "95% on real transactions" metric. That metric needs a large, varied set and is still open.
- **The pool is not the ledger.** A transaction can be refused by the node's pool before any block (stale nonce, fee too low). premortem's ledger replay does not model pool rules. Two are modelled by hand now: the fee payer nonce (pre-flight, already) and the minimum fee (`Fee_below_pool_minimum`, added after this run found the gap). Other pool rules (pool replacement fee, size limits) are not modelled. The pool names a stale nonce `Invalid_nonce`; the ledger name is `Account_nonce_precondition_unsatisfied`; the verdict is the same.
- **The fee rule was fitted to one observation.** `fee-below-minimum` first came out wrong (predicted success), and the check was added because of it, so that row agreeing now says little. The two threshold rows (999,999 refused, 1,000,000 accepted) were measured after the constant was chosen (0.001 MINA, the protocol minimum) and are the real test of it. Only devnet was measured.
- **Chain code names.** The chain spells indexed codes `Account_app_state_<N>_precondition_unsatisfied`; premortem uses one code plus the field index (`canonicalCode`). `failedOnChain` keeps the chain's own spelling.

## Round 2: end-to-end on a richer zkApp (2026-12-24)

A second zkApp, `Vault` (`spikes/vault.ts`), was deployed to devnet: actions and events, balance and time-window preconditions, deposits only through a method (receive permission is proof), `setPermissions` impossible. 21 cases (`spikes/s7-devnet-e2e.ts`, rows in `spikes/devnet-e2e-results.json`), each simulated, then sent, then compared with what the chain did.

- **Verdict: 20 of 21 agree. Failure codes: 10 of 10 agree** (cases where both sides had codes).
- **8 distinct ledger codes** were compared: `Update_not_permitted_balance`, `Account_balance_precondition_unsatisfied`, `Overflow`, `Account_app_state_precondition_unsatisfied`, `Account_action_state_precondition_unsatisfied`, `Protocol_state_precondition_unsatisfied`, `Valid_while_precondition_unsatisfied`, `Account_is_new_precondition_unsatisfied`. With round 1 that is 10 distinct ledger codes checked against the chain (of 46 known).
- Also agreed: a failure in the middle of a multi-update transaction (the others come back as `Cancelled`), a successful 4-update transaction, a delegate change, two concurrent bumps (the second fails on state).
- **The one miss: `wrong-verification-key`.** A MirrorTarget proof sent to the Vault address: premortem says success, the node's pool refuses it (`Invalid_proof`). At the time proofs were not verified, only assumed valid. **Fixed afterwards (2026-12-26):** premortem now verifies each proof against the verification key the account has on chain, on the transaction as sent (`spikes/s8-proof-check.ts`). Rebuilt against devnet the same way (a MirrorTarget proof aimed at the Vault address, nothing sent), premortem answers `Invalid_proof` on that proof; a valid proof for the deployed MirrorTarget comes back `valid`, and the same proof with one field changed afterwards comes back `Invalid_proof`. A check takes about 1 s. This was not sent to the pool again, so the agreement with the node's answer is by the earlier run, not a new one.
- **One row agrees only by verdict.** `fee-payer-valid-until-expired`: premortem says `Protocol_state_precondition_unsatisfied`, the pool refuses it earlier with `Expired`. Same outcome (never included), different reason. Pool rules other than the nonce and the minimum fee are still not modelled.
- Not covered: custom tokens, large state, real concurrency, mainnet. Same unofficial node as round 1. Cases ran one after the other. Small sample, one zkApp, one network.

## What round 1 found (all fixed, with tests)

1. `simulate()` left o1js' global active network on its scratch `LocalBlockchain`, so a caller that simulated and then called `tx.send()` in the same process sent to the scratch chain. It now restores the previous instance (also when the run throws). CLI, web and MCP never send, so they were not affected.
2. premortem sometimes read `account: null` for an account that exists. **Cause found on 2026-12-20:** o1js keeps one process-wide list of fallback nodes (set by `Mina.Network({ mina: [a, b] })`) and races it against every request, taking the first answer, so the caller's unsynced second node could answer for premortem. The harness configured exactly that. `GraphqlSource` now empties that list while its own requests run (`source-fallbacks.test.ts` reproduces the race offline). It also asks up to 3 times before reporting "not found"; that alone did not help against the race. The `#attempt1` rows in the results file are consistent with this cause, but were not re-run to prove it, and stay **not counted**. Still possible: if the first node errors and a fallback that is behind answers "not found", premortem believes it.
3. Pool minimum fee (above).

## Caveats

- The devnet GraphQL node used (`mina-devnet-graphql.aurowallet.com`) comes from Auro's status page, **not** from official Mina / o1Labs docs. The user approved it on 2026-12-18. It was flaky during the run (502, "Could not obtain best chain", null accounts); the harness retries network errors and never counts them as a verdict. The Minascan devnet node was in bootstrap.
- A `502` on `sendZkapp` can still mean the transaction entered the pool. The harness checks the pool before re-sending.
- Results depend on node health and timing. The keys are throwaway (`spikes/.keys/devnet.json`, gitignored).
- Hash lookup still only reaches the last ~290 blocks (~14 h on mainnet).
