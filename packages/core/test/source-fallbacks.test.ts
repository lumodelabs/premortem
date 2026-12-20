import { readFileSync } from 'node:fs';
import { createServer, Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { fetchAccount, PublicKey, setGraphqlEndpoints } from 'o1js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { GraphqlSource } from '../src/source.js';

// o1js keeps a process-wide list of fallback nodes (set by `Mina.Network({ mina: [a, b] })`) and RACES them against
// the URL of each request: the first answer wins. A caller's own list must not decide what premortem reads.

const fixture = JSON.parse(readFileSync(new URL('./fixtures/real/mainnet-token-tx.json', import.meta.url), 'utf8'));
const [accountRequest, accountResponse] = Object.entries(fixture.responses as Record<string, string>).find(
  ([q, r]) => /account\(/.test(q) && !!JSON.parse(r).data?.account
)!;
const publicKey = /publicKey: ?\\?"(B62q[1-9A-HJ-NP-Za-km-z]+)/.exec(accountRequest)![1]!;
const tokenId = /token: ?\\?"([1-9A-HJ-NP-Za-km-z]+)/.exec(accountRequest)![1]!;

const hits = { good: 0, stale: 0 };
const serve = (name: keyof typeof hits, delayMs: number, body: string) =>
  new Promise<Server>((ok) => {
    const s = createServer((_req, res) => {
      hits[name]++;
      setTimeout(() => res.writeHead(200, { 'content-type': 'application/json' }).end(body), delayMs);
    });
    s.listen(0, '127.0.0.1', () => ok(s));
  });
const urlOf = (s: Server) => `http://127.0.0.1:${(s.address() as AddressInfo).port}/graphql`;

let good: Server;
let stale: Server;
beforeAll(async () => {
  good = await serve('good', 150, accountResponse);
  stale = await serve('stale', 0, '{"data":{"account":null}}'); // answers first, and wrongly
  setGraphqlEndpoints([urlOf(good), urlOf(stale)]); // what a caller's own Mina.Network() does
});
afterAll(() => {
  good.close();
  stale.close();
});

describe('GraphqlSource and the caller\'s o1js fallback nodes', () => {
  it('asks only the endpoint it was given', async () => {
    const source = new GraphqlSource([urlOf(good)]);
    const account = await source.getAccount(publicKey, tokenId);
    expect(account).toBeDefined();
    expect(hits.stale).toBe(0);
  });

  it('holds for overlapping requests and puts the caller\'s list back afterwards', async () => {
    const source = new GraphqlSource([urlOf(good)]);
    const all = await Promise.all([source.getAccount(publicKey, tokenId), source.getAccount(publicKey, tokenId)]);
    expect(all.every(Boolean)).toBe(true);
    expect(hits.stale).toBe(0);
    await fetchAccount({ publicKey: PublicKey.fromBase58(publicKey) }, urlOf(good));
    expect(hits.stale).toBeGreaterThan(0); // the caller's own requests use their fallbacks as before
  });
});
