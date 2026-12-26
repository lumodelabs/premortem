import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { GraphqlSource, locateO1jsFetchModule } from '../src/source.js';
import type { ChainAccount } from '../src/types.js';

const ACCOUNT = { balance: '1' } as unknown as ChainAccount;

/** A GraphqlSource whose node answers are scripted, one per ask. */
class Scripted extends GraphqlSource {
  calls = 0;
  constructor(private script: (ChainAccount | undefined | Error)[], checks = 3) {
    super(['http://node.invalid/graphql'], 1000, checks, 0);
  }
  protected override async fetchOnce(): Promise<ChainAccount | undefined> {
    const next = this.script[Math.min(this.calls++, this.script.length - 1)];
    if (next instanceof Error) throw next;
    return next;
  }
}

describe('GraphqlSource: "account not found" is confirmed before it is believed', () => {
  it('returns the account when the node first says "not found" and then has it', async () => {
    const s = new Scripted([undefined, ACCOUNT]);
    expect(await s.getAccount('B62q', '1')).toBe(ACCOUNT);
    expect(s.calls).toBe(2);
  });

  it('returns the account on the third ask too', async () => {
    const s = new Scripted([undefined, undefined, ACCOUNT]);
    expect(await s.getAccount('B62q', '1')).toBe(ACCOUNT);
    expect(s.calls).toBe(3);
  });

  it('asks only once when the account is there', async () => {
    const s = new Scripted([ACCOUNT]);
    expect(await s.getAccount('B62q', '1')).toBe(ACCOUNT);
    expect(s.calls).toBe(1);
  });

  it('believes "not found" after the configured number of identical answers', async () => {
    const s = new Scripted([undefined]);
    expect(await s.getAccount('B62q', '1')).toBeUndefined();
    expect(s.calls).toBe(3);
  });

  it('can be told to believe the first answer', async () => {
    const s = new Scripted([undefined], 1);
    expect(await s.getAccount('B62q', '1')).toBeUndefined();
    expect(s.calls).toBe(1);
  });

  it('does not retry errors: they stay errors', async () => {
    const s = new Scripted([new Error('502 Bad Gateway')]);
    await expect(s.getAccount('B62q', '1')).rejects.toThrow('502');
    expect(s.calls).toBe(1);
  });
});

describe('locateO1jsFetchModule', () => {
  /** A project the way a deployment that copies only traced files lays it out: o1js in the pnpm store, not linked from the app. */
  function store() {
    const root = mkdtempSync(join(tmpdir(), 'premortem-o1js-'));
    const fetchFile = join(root, 'node_modules/.pnpm/o1js@3.1.0/node_modules/o1js/dist/node/lib/mina/v1/fetch.js');
    mkdirSync(join(fetchFile, '..'), { recursive: true });
    writeFileSync(fetchFile, 'export const networkConfig = {};');
    mkdirSync(join(root, 'packages/web/.next'), { recursive: true });
    return { root, fetchFile };
  }
  const refuse = () => {
    throw new Error("Cannot find module 'o1js'");
  };

  it('finds the real o1js in this repository', () => {
    expect(locateO1jsFetchModule()).toMatch(/lib\/mina\/v1\/fetch\.js$/);
  });

  it('uses the module path when it resolves', () => {
    const { root, fetchFile } = store();
    try {
      const entry = join(root, 'node_modules/.pnpm/o1js@3.1.0/node_modules/o1js/dist/node/index.cjs');
      expect(locateO1jsFetchModule({ resolve: () => entry, roots: [] })).toBe(pathToFileURL(fetchFile).href);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('looks in the pnpm store, going up from the working directory, when the module path does not resolve', () => {
    const { root, fetchFile } = store();
    try {
      expect(locateO1jsFetchModule({ resolve: refuse, roots: [join(root, 'packages/web/.next')] })).toBe(pathToFileURL(fetchFile).href);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('says so, as an internal error, when o1js is nowhere', () => {
    const empty = mkdtempSync(join(tmpdir(), 'premortem-none-'));
    try {
      expect(() => locateO1jsFetchModule({ resolve: refuse, roots: [empty] })).toThrow(/Could not find o1js/);
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });
});
