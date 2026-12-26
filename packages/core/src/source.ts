import { fetchAccount, fetchLastBlock, PublicKey, Field, TokenId, initializeBindings } from 'o1js';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ChainAccount, DEFAULT_TOKEN_ID, NetworkState, PremortemError, StateSource } from './types.js';

export interface NetworkConfig {
  graphql: string[];
  archive: string[];
  networkId: string;
  source?: string;
  status?: string;
}

/** Endpoints live in `config/networks.json` inside this package (it ships with it), never in logic. */
export function loadNetworks(path?: string): Record<string, NetworkConfig> {
  const file = path ?? fileURLToPath(new URL('../config/networks.json', import.meta.url));
  const raw = JSON.parse(readFileSync(file, 'utf8'));
  delete raw._comment;
  return raw;
}

/** Resolve `mainnet` / `devnet` / a custom GraphQL URL to a list of endpoints. */
export function resolveEndpoints(network: string | { graphql: string[] }): string[] {
  if (typeof network === 'object') return network.graphql;
  if (/^https?:\/\//.test(network)) return [network];
  const cfg = loadNetworks()[network];
  if (!cfg) throw new PremortemError(`Unknown network "${network}". Use mainnet, devnet or a GraphQL URL.`, 'invalid-input');
  if (cfg.graphql.length === 0) throw new PremortemError(`No GraphQL endpoint configured for "${network}".`, 'invalid-input');
  return cfg.graphql;
}

export async function withEndpoints<T>(endpoints: string[], what: string, fn: (url: string) => Promise<T>): Promise<T> {
  const errors: string[] = [];
  for (const url of endpoints) {
    try {
      return await fn(url);
    } catch (e) {
      errors.push(`${url}: ${(e as Error).message}`);
    }
  }
  throw new PremortemError(`Could not ${what} (${errors.join(' | ')})`, 'network');
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/*
 * o1js keeps ONE process-wide list of fallback nodes (`Mina.Network({ mina: [a, b] })` sets it) and races it against
 * the URL of every request, taking the first answer. So a caller's own config would decide what we read: a node that
 * is still syncing answers first with "no such account", or the list even points at another network. The public API can
 * set that list but not read it, hence the module path. It is emptied only while our own requests are running.
 */
// getBuiltinModule: bundlers (Turbopack) otherwise follow the resolve() statically and fail on o1js' CJS build. The same
// goes for fs and path below: a bundler that sees path.join(process.cwd(), ...) would pull the whole project into the output.
const builtin = (name: string): any => (process as any).getBuiltinModule(name);

/**
 * Where o1js' own `lib/mina/v1/fetch.js` is, as a file URL. Normally `resolve('o1js')` from this file finds it. In a
 * deployment that copies only the files a bundler traced (Vercel), o1js sits in the pnpm store and is not linked from here,
 * so it is looked for there, going up from the working directory. Exported for tests.
 */
export function locateO1jsFetchModule(opts: { resolve?: () => string; roots?: string[] } = {}): string {
  const { existsSync, readdirSync } = builtin('node:fs');
  const { dirname, join, parse } = builtin('node:path');
  const tail = 'lib/mina/v1/fetch.js';
  try {
    const entry = (opts.resolve ?? (() => builtin('node:module').createRequire(import.meta.url).resolve('o1js')))();
    const file = join(dirname(entry), tail);
    if (existsSync(file)) return builtin('node:url').pathToFileURL(file).href;
  } catch {
    /* not linked from here: look in the store */
  }
  const starts: string[] = opts.roots ?? [process.cwd()];
  for (let dir of starts) {
    for (;;) {
      const modules = join(dir, 'node_modules');
      const homes = [join(modules, 'o1js')];
      try {
        for (const name of readdirSync(join(modules, '.pnpm'))) if (name.startsWith('o1js@')) homes.push(join(modules, '.pnpm', name, 'node_modules', 'o1js'));
      } catch {
        /* no pnpm store here */
      }
      for (const home of homes) {
        const file = join(home, 'dist/node', tail);
        if (existsSync(file)) return builtin('node:url').pathToFileURL(file).href;
      }
      const up = dirname(dir);
      if (up === dir || dir === parse(dir).root) break;
      dir = up;
    }
  }
  throw new PremortemError('Could not find o1js to read its fallback node list from.', 'internal');
}
let o1jsFetchModule: string | undefined;
const none: string[] = [];
let running = 0;
let callersFallbacks: string[] = none;

async function withoutCallerFallbacks<T>(fn: () => Promise<T>): Promise<T> {
  o1jsFetchModule ??= locateO1jsFetchModule();
  const { networkConfig } = await import(/* turbopackIgnore: true */ /* webpackIgnore: true */ o1jsFetchModule);
  if (!Array.isArray(networkConfig?.minaFallbackEndpoints)) {
    throw new PremortemError('o1js no longer exposes its fallback node list where premortem expects it.', 'internal');
  }
  if (running++ === 0) {
    callersFallbacks = networkConfig.minaFallbackEndpoints;
    networkConfig.minaFallbackEndpoints = none;
  }
  try {
    return await fn();
  } finally {
    // put it back, unless the caller configured a new network in the meantime
    if (--running === 0 && networkConfig.minaFallbackEndpoints === none) networkConfig.minaFallbackEndpoints = callersFallbacks;
  }
}

/**
 * Live chain state through o1js' GraphQL helpers. Tries the configured endpoints in order.
 *
 * A public node that is struggling (restarting, behind a flapping proxy) can answer "account not found" for an account
 * that exists. Read as the truth, that makes premortem say "fee payer not found" or "this account will be created" about
 * a healthy transaction. So a "not found" answer is only believed after `notFoundChecks` identical answers in a row;
 * any answer that does return the account wins. Errors are not retried here: they stay errors.
 */
export class GraphqlSource implements StateSource {
  constructor(
    private endpoints: string[],
    private timeoutMs = 20_000,
    private notFoundChecks = 3,
    private recheckDelayMs = 500
  ) {}

  describe() {
    return this.endpoints.join(', ');
  }

  async getAccount(publicKey: string, tokenId: string): Promise<ChainAccount | undefined> {
    for (let i = 0; i < this.notFoundChecks; i++) {
      const account = await this.fetchOnce(publicKey, tokenId);
      if (account) return account;
      if (i < this.notFoundChecks - 1) await sleep(this.recheckDelayMs);
    }
    return undefined;
  }

  /** One round of asking the endpoints. `undefined` means the node said "not found". */
  protected async fetchOnce(publicKey: string, tokenId: string): Promise<ChainAccount | undefined> {
    await initializeBindings();
    return withEndpoints(this.endpoints, `fetch account ${publicKey}`, async (url) => {
      const res: any = await withoutCallerFallbacks(() =>
        fetchAccount(
          { publicKey: PublicKey.fromBase58(publicKey), tokenId: tokenId === DEFAULT_TOKEN_ID ? undefined : Field.from(TokenId.fromBase58(tokenId)) },
          url,
          { timeout: this.timeoutMs }
        )
      );
      if (res.account) return res.account as ChainAccount;
      const status = res.error?.statusCode;
      const msg: string = res.error?.statusText ?? '';
      // o1js reports "account not found" as a 404-like error; everything else is a real failure
      if (status === 404 || /could not find account|not found/i.test(msg)) return undefined;
      throw new Error(`${status ?? ''} ${msg}`.trim() || 'unknown fetch error');
    });
  }

  async getNetworkState(): Promise<NetworkState> {
    await initializeBindings();
    return withEndpoints(this.endpoints, 'fetch the last block', (url) => withoutCallerFallbacks(() => fetchLastBlock(url)));
  }
}

/** In-memory chain state, for tests and for replaying recorded state. */
export class InMemorySource implements StateSource {
  private accounts = new Map<string, ChainAccount>();
  constructor(private networkState: NetworkState, private label = 'in-memory') {}

  set(publicKey: string, account: ChainAccount, tokenId = DEFAULT_TOKEN_ID) {
    this.accounts.set(`${publicKey}:${tokenId}`, account);
    return this;
  }
  describe() {
    return this.label;
  }
  async getAccount(publicKey: string, tokenId: string): Promise<ChainAccount | undefined> {
    return this.accounts.get(`${publicKey}:${tokenId}`);
  }
  async getNetworkState(): Promise<NetworkState> {
    return this.networkState;
  }
}
