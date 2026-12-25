export type Network = { kind: 'mainnet' } | { kind: 'devnet' } | { kind: 'demo' } | { kind: 'custom'; url: string };

/** `demo` is the built-in chain the three examples run on. It is not in the picker until an example is loaded. */
export const networkName = (n: Network) => (n.kind === 'custom' ? 'Your endpoint' : n.kind === 'devnet' ? 'Devnet' : n.kind === 'demo' ? 'Demo chain' : 'Mainnet');

/** A custom endpoint must be a full http(s) URL before anything runs. */
export function networkReady(n: Network): boolean {
  if (n.kind !== 'custom') return true;
  try {
    const u = new URL(n.url.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}
