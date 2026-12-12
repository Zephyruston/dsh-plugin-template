import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { satisfies } from 'semver'

const root = process.cwd()
const clean = path => path.replace(/^\.\//, '')

const manifests = new Map([
  ['.', JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))],
  ...readdirSync(join(root, 'packages'), { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => [entry.name, JSON.parse(readFileSync(join(root, 'packages', entry.name, 'package.json'), 'utf8'))]),
])

let failed = false
const fail = message => {
  console.error(`[check-manifest] ${message}`)
  failed = true
}

const versions = [...manifests.values()].map(manifest => manifest.version)
if (new Set(versions).size !== 1) {
  fail(`all packages must share one version, got: ${[...manifests.entries()].map(([name, manifest]) => `${name}@${manifest.version}`).join(', ')}`)
}

const rootManifest = manifests.get('.')
for (const [name, version] of Object.entries(rootManifest.devDependencies)) {
  if (!name.startsWith('@deepseek-ai/')) continue
  if (!/^\d/.test(version)) fail(`root devDependency ${name} must be an exact pin, got ${version}`)
}

for (const [name, pin] of Object.entries(rootManifest.peerDependencies ?? {})) {
  if (!/^\d/.test(rootManifest.devDependencies[name] ?? '')) fail(`peer ${name} must be mirrored by an exact devDependency pin`)
  else if (!satisfies(rootManifest.devDependencies[name], pin, { includePrerelease: true })) fail(`devDependency pin ${rootManifest.devDependencies[name]} does not satisfy peer range ${pin} of ${name}`)
}

const workspaceDeps = Object.entries(rootManifest.dependencies ?? {})
  .filter(([, range]) => range.startsWith('workspace:'))
  .map(([name]) => name)
const bundled = rootManifest.bundleDependencies ?? []
for (const name of workspaceDeps) {
  if (!bundled.includes(name)) fail(`root bundleDependencies must include ${name}, otherwise the packed tarball looks it up in the registry`)
}
for (const name of bundled) {
  if (!workspaceDeps.includes(name)) fail(`root bundleDependencies lists ${name}, which is not a workspace dependency`)
}

assert.ok(rootManifest.engines?.dsh !== undefined)
const range = rootManifest.engines.dsh
for (const admitted of ['0.2.2-rc.1', '0.2.2-rc.2', '0.2.2-rc.3', '0.2.2-rc.4', '0.2.2-rc.5', '0.2.2', '0.2.3', '0.3.0-alpha.1', '0.3.0-rc.1', '0.3.0']) {
  if (!satisfies(admitted, range)) fail(`engines.dsh must admit ${admitted}`)
}
for (const refused of ['0.1.7', '0.2.0-rc.1', '0.2.1']) {
  if (satisfies(refused, range)) fail(`engines.dsh must refuse ${refused}`)
}

const patch = clean(rootManifest.dsh?.bundle?.patch ?? '')
if (patch === '') fail('the root manifest must declare dsh.bundle.patch')
else if (!existsSync(join(root, patch))) fail(`dsh.bundle.patch target ${patch} does not exist`)

for (const [name, manifest] of manifests) {
  const dir = name === '.' ? root : join(root, 'packages', name)
  if (manifest.dsh?.client !== undefined) {
    const clientTarget = clean(manifest.exports?.['./client'] ?? '')
    if (clientTarget === '') fail(`${name}: dsh.client requires an exports["./client"] entry`)
    else if (!existsSync(join(dir, clientTarget))) fail(`${name}: exports["./client"] target ${clientTarget} does not exist (run pnpm build)`)
  }
  for (const value of Object.values(manifest.exports ?? {})) {
    const targets = typeof value === 'string' ? [value] : Object.values(value ?? {})
    for (const target of targets) {
      const path = typeof target === 'string' ? target : (target.default ?? target.types)
      if (path === undefined || path.includes('*') || clean(path) === 'package.json') continue
      if (!existsSync(join(dir, clean(path)))) fail(`${name}: exports target ${path} does not exist (run pnpm build)`)
    }
  }
  const files = manifest.files ?? []
  for (const target of Object.values(manifest.exports ?? {}).flatMap(value => (typeof value === 'string' ? [value] : Object.values(value ?? {}))).map(path => (typeof path === 'string' ? path : (path.default ?? path.types)))) {
    if (target === undefined || target.includes('*')) continue
    const cleaned = clean(target)
    if (cleaned === 'package.json') continue
    const covered = files.some(entry => entry === cleaned || (entry.endsWith('*') && cleaned.startsWith(entry.slice(0, -1))) || (entry.endsWith('/') && cleaned.startsWith(entry)) || !entry.includes('.') && cleaned.startsWith(`${entry}/`))
    if (!covered) fail(`${name}: exports target ${target} is not covered by files`)
  }
}

if (failed) {
  console.error('[check-manifest] FAILED')
  process.exit(1)
}
console.log('[check-manifest] ok')
