// Bundles the Worker into one file: node scripts/build-worker.mjs [entry] [out]
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
// The database's certificate marks its host names as critical. subtls 0.5.0 stops at that flag, so read past it. Every check still runs.
const AT = 'if (extOID === "2.5.29.17") {';
const readCriticalNames = { name: 'read-critical-names', setup(b) {
  b.onLoad({ filter: /subtls[\\/]index\.js$/ }, ({ path }) => {
    const s = readFileSync(path, 'utf8'); if (s.split(AT).length !== 2) throw new Error('subtls has changed. Look at this patch again.');
    return { contents: s.replace(AT, `${AT}\n          { const t = await cb.readUint8(); cb.offset--; if (t === universalTypeBoolean) await cb.readASN1Boolean(0); }`), loader: 'js' };
  });
} };
const root = new URL('../', import.meta.url).pathname;
await build({ entryPoints: [process.argv[2] ?? `${root}worker/index.ts`], outfile: process.argv[3] ?? `${root}.data/worker.js`, absWorkingDir: root, bundle: true, format: 'esm', platform: 'node', conditions: ['workerd', 'worker'],
  external: ['cloudflare:*', 'pg-native'], banner: { js: "import { createRequire } from 'node:module'; const require = createRequire('/');" }, plugins: [readCriticalNames], logLevel: 'error' });
