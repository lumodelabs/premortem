import type { NextConfig } from 'next';

const config: NextConfig = {
  // o1js ships WASM and worker threads; it must be loaded by Node, not bundled.
  // @lumode/premortem-core is external too so it resolves to its built `dist`.
  serverExternalPackages: ['o1js', '@lumode/premortem-core'],
  poweredByHeader: false,
  // The endpoints for `mainnet` and `devnet` are read from a file inside @lumode/premortem-core. Nothing imports it, so the
  // tracer would leave it out of the deployed function and the named networks would fail.
  outputFileTracingIncludes: { '/api/simulate': ['../core/config/networks.json'] },
  // `page.dev.tsx` (the design preview on fixtures) is a route in development only.
  pageExtensions: process.env.NODE_ENV === 'production' ? ['tsx', 'ts'] : ['tsx', 'ts', 'dev.tsx'],
  // the transaction JSON never leaves memory: keep proxies and CDNs from caching responses
  async headers() {
    return [{ source: '/api/:path*', headers: [{ key: 'Cache-Control', value: 'no-store' }] }];
  },
};

export default config;
