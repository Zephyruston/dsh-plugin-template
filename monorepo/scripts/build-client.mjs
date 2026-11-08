import { build } from 'esbuild'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const pkg = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8'))

await build({
  entryPoints: ['src/client/index.ts'],
  outfile: 'lib/client.js',
  bundle: true,
  format: 'cjs',
  platform: 'neutral',
  target: 'es2023',
  jsx: 'automatic',
  external: ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client'],
  minify: !process.argv.includes('--watch'),
  sourcemap: !process.argv.includes('--watch'),
  banner: {
    js: `window.__ModuleLoader__.load({ id: ${JSON.stringify(pkg.name)}, factory: (require) => {const module = { exports: {} };const exports = module.exports;`,
  },
  footer: {
    js: 'return module.exports}})',
  },
})
