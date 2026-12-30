#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const single = join(root, 'single-package')
const mono = join(root, 'monorepo')

const shared = ['.oxlintrc.json', '.oxlintrc.staged.json', 'lefthook.yml', '.jscpd.json', 'compatibility.json', 'UPGRADING.md', 'scripts/template-check.mjs', 'scripts/register.sh', 'scripts/unregister.mjs']
const json = (dir, file) => JSON.parse(readFileSync(join(dir, file), 'utf8'))
const entries = value => Object.entries(value ?? {}).sort(([a], [b]) => a.localeCompare(b))

let failed = false
const fail = message => {
  console.error(`[template-parity] ${message}`)
  failed = true
}

const firstLine = (left, right) => {
  if (left === right) return null
  const leftLines = left.split('\n')
  const rightLines = right.split('\n')
  const length = Math.max(leftLines.length, rightLines.length)
  for (let index = 0; index < length; index += 1) {
    if (leftLines[index] !== rightLines[index]) return index + 1
  }
  return 1
}

for (const file of shared) {
  const left = readFileSync(join(single, file), 'utf8')
  const right = readFileSync(join(mono, file), 'utf8')
  const line = firstLine(left, right)
  if (line !== null) fail(`${file} differs at line ${line}`)
}

const compatibility = json(single, 'compatibility.json')
const union = compatibility.lines.map(line => line.range).join(' || ')
const singleManifest = json(single, 'package.json')
const monoManifest = json(mono, 'package.json')
const monoHost = json(join(mono, 'packages', 'host'), 'package.json')

if (singleManifest.engines?.dsh !== union) fail(`single-package engines.dsh must equal ${union}`)
if (monoManifest.engines?.dsh !== union) fail(`monorepo engines.dsh must equal ${union}`)

const dshPins = manifest => entries(manifest.devDependencies).filter(([name]) => name.startsWith('@deepseek-ai/'))
const singlePins = JSON.stringify(dshPins(singleManifest))
const monoPins = JSON.stringify(dshPins(monoManifest))
if (singlePins !== monoPins) fail('the @deepseek-ai devDependency pins differ between templates')

const singlePeers = JSON.stringify(entries(singleManifest.peerDependencies))
const monoPeers = JSON.stringify(entries(monoHost.peerDependencies))
if (singlePeers !== monoPeers) fail('the host peer ranges differ between templates')

if (failed) {
  console.error('[template-parity] FAILED')
  process.exit(1)
}
console.log('[template-parity] ok')
