import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { satisfies } from 'semver'

const root = fileURLToPath(new URL('..', import.meta.url))
const clean = path => path.replace(/^\.\//, '')

const compatibility = JSON.parse(readFileSync(join(root, 'compatibility.json'), 'utf8'))
const union = compatibility.lines.map(line => line.range).join(' || ')
const routeSource = readFileSync(join(root, 'packages', 'host', 'src', 'route.ts'), 'utf8')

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
for (const [, manifest] of manifests) {
  for (const [name, version] of Object.entries(manifest.devDependencies ?? {})) {
    if (!name.startsWith('@deepseek-ai/')) continue
    if (!/^\d/.test(version)) fail(`${name} must be an exact pin, got ${version}`)
  }
}

if (compatibility.schemaVersion !== 1) fail(`compatibility.json schemaVersion must be 1, got ${compatibility.schemaVersion}`)
if (!compatibility.lines.some(line => line.id === compatibility.current)) fail(`compatibility.json current ${compatibility.current} must name a supported line`)
if (rootManifest.engines?.dsh !== union) fail(`engines.dsh must equal ${union}, got ${rootManifest.engines?.dsh}`)

for (const [name, range] of Object.entries(compatibility.pins)) {
  const pin = rootManifest.devDependencies?.[name]
  if (pin !== range) fail(`${name} must be pinned exactly at ${range}, got ${pin}`)
}

for (const [name, range] of Object.entries(compatibility.peers)) {
  const owners = [...manifests.entries()].filter(([, manifest]) => manifest.peerDependencies?.[name] !== undefined)
  if (owners.length === 0) fail(`no package declares the ${name} peer`)
  for (const [packageName, manifest] of owners) {
    if (manifest.peerDependencies[name] !== range) fail(`${packageName}: ${name} peer must equal ${range}, got ${manifest.peerDependencies[name]}`)
  }
}

for (const version of compatibility.probes.admit) {
  if (!satisfies(version, union)) fail(`${version} must satisfy ${union}`)
}
for (const version of compatibility.probes.refuse) {
  if (satisfies(version, union)) fail(`${version} must not satisfy ${union}`)
}

for (const line of compatibility.lines) {
  for (const marker of line.markers) {
    if (!routeSource.includes(marker)) fail(`packages/host/src/route.ts must contain the ${line.id} marker ${JSON.stringify(marker)}`)
  }
}

for (const [name, manifest] of manifests) {
  for (const [peer, range] of Object.entries(manifest.peerDependencies ?? {})) {
    const pin = rootManifest.devDependencies?.[peer]
    if (!/^\d/.test(pin ?? '')) fail(`${name}: peer ${peer} must be mirrored by an exact root devDependency pin`)
    else if (!satisfies(pin, range, { includePrerelease: true })) fail(`${name}: devDependency pin ${pin} does not satisfy peer range ${range} of ${peer}`)
  }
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
