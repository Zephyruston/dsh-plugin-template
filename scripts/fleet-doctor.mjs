#!/usr/bin/env node
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const root = fileURLToPath(new URL('..', import.meta.url))
const single = join(root, 'single-package')
const skillNames = ['dsh-plugin-dev', 'dsh-plugin-publish', 'dsh-plugin-quality']

const args = process.argv.slice(2)
const strict = args.includes('--strict')
const target = args.find(arg => arg !== '--strict')
if (target === undefined) {
  console.error('usage: node scripts/fleet-doctor.mjs <plugins-dir> [--strict]')
  process.exit(2)
}
const scanRoot = resolve(target)
if (!existsSync(scanRoot)) {
  console.error(`fleet-doctor: ${scanRoot} does not exist`)
  process.exit(2)
}

const readJson = path => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return null
  }
}
const readText = path => {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return null
  }
}
const git = (repo, args) => {
  try {
    return execFileSync('git', args, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return null
  }
}
const sourceOf = repo => {
  const chunks = []
  for (const base of ['src/host', 'packages/host/src']) {
    const dir = join(repo, base)
    if (!existsSync(dir)) continue
    const walk = (current, depth) => {
      if (depth > 3) return
      for (const entry of readdirSync(current, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name === '.git') continue
        const path = join(current, entry.name)
        if (entry.isDirectory()) walk(path, depth + 1)
        else if (/\.(ts|tsx|mts|cts|js|mjs)$/.test(entry.name)) {
          const text = readText(path)
          if (text !== null) chunks.push(text)
        }
      }
    }
    walk(dir, 0)
  }
  return chunks.join('\n')
}
const claimedLines = range => {
  const lines = new Set()
  for (const part of range.split('||').map(value => value.trim()).filter(Boolean)) {
    const match = part.match(/^>=\s*(\d+)\.(\d+)/)
    if (match !== null) lines.add(`${match[1]}.${match[2]}`)
  }
  return lines
}
const normalizeSkill = (text, replacements) => {
  let normalized = text
  for (const { from, to } of [...(replacements ?? [])].reverse()) normalized = normalized.split(to).join(from)
  return normalized
}

const templateTag = git(root, ['describe', '--tags', '--match', 'dsh-v*', '--abbrev=0'])
const templateSkills = Object.fromEntries(
  skillNames.map(name => {
    const text = readText(join(root, '.agents', 'skills', name, 'SKILL.md'))
    return [name, text === null ? null : createHash('sha256').update(text).digest('hex')]
  }),
)
const templateCompatibility = readJson(join(single, 'compatibility.json'))

const rows = []
const errors = new Set()
const warnings = new Set()

for (const entry of readdirSync(scanRoot, { withFileTypes: true })) {
  if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name === 'node_modules') continue
  const repo = join(scanRoot, entry.name)
  const manifest = readJson(join(repo, 'package.json'))
  if (manifest === null) continue

  const provenance = readJson(join(repo, '.dsh-template.json'))
  const compatibility = readJson(join(repo, 'compatibility.json'))
  const range = typeof manifest.engines?.dsh === 'string' ? manifest.engines.dsh : ''
  const parts = range.split('||').map(value => value.trim()).filter(Boolean)
  const openRange = parts.some(part => !part.includes('<'))
  const lines = claimedLines(range)
  const source = sourceOf(repo)
  const hasHost = source.length > 0
  const flags = []
  const add = (flag, error = false) => {
    flags.push(flag)
    if (error) errors.add(flag)
    else warnings.add(flag)
  }

  if (openRange) add('open-range', true)
  if (parts.length === 0) add('no-range', true)

  const skillsPresent = skillNames.filter(name => existsSync(join(repo, '.agents', 'skills', name, 'SKILL.md')))
  const gitLog = git(repo, ['log', '--format=%s']) ?? ''
  const contributing = readText(join(repo, 'CONTRIBUTING.md')) ?? ''
  const derived = provenance !== null || skillsPresent.length > 0 || contributing.includes('改名 checklist') || gitLog.includes('bootstrap from dsh-plugin-template')
  if (!derived) add('not-template-derived')

  const base = provenance?.source?.baseTag ?? (provenance?.source?.baseCommit === null || provenance?.source?.baseCommit === undefined ? '-' : provenance.source.baseCommit.slice(0, 12))
  if (provenance?.source?.baseTag !== null && provenance?.source?.baseTag !== undefined && templateTag !== null && provenance.source.baseTag !== templateTag) add('stale')

  let pins = '-'
  const dshDeps = Object.entries(manifest.devDependencies ?? {}).filter(([name]) => name.startsWith('@deepseek-ai/'))
  if (dshDeps.length > 0) {
    pins = 'ok'
    if (dshDeps.some(([, version]) => !/^\d/.test(version))) {
      pins = 'range'
      add('pin-range', true)
    }
    const expected = compatibility?.pins ?? (lines.has('0.3') ? templateCompatibility?.pins : undefined)
    if (expected !== undefined) {
      for (const [name, version] of dshDeps) {
        if (expected[name] !== undefined && expected[name] !== version) {
          pins = 'mismatch'
          add('pin-mismatch', true)
        }
      }
    }
  }

  let markers = '-'
  if (hasHost) {
    const fence = source.includes('requestRejection({ headers })')
    const auth = source.includes("auth: 'required'")
    const anonymous = source.includes("auth: 'anonymous'")
    if (lines.has('0.2') && !fence) {
      markers = 'no-fence'
      add('no-fence', true)
    } else if ((lines.has('0.3') || lines.has('0.4')) && !auth) {
      markers = 'no-auth'
      add('no-explicit-auth')
    } else {
      markers = 'ok'
    }
    if (anonymous) add('anonymous-auth', true)
  }

  let skills = '-'
  if (skillsPresent.length === 0) {
    if (derived) add('no-skills')
  } else if (provenance === null) {
    skills = 'unverified'
    add('skills-unverified')
  } else {
    const modified = skillsPresent.some(name => {
      if (provenance.skills?.[name] === undefined) return false
      const text = readText(join(repo, '.agents', 'skills', name, 'SKILL.md'))
      return text === null || createHash('sha256').update(normalizeSkill(text, provenance.replacements)).digest('hex') !== provenance.skills[name]
    })
    const stale = skillsPresent.some(name => {
      const text = readText(join(repo, '.agents', 'skills', name, 'SKILL.md'))
      if (text === null) return true
      const normalized = normalizeSkill(text, provenance.replacements)
      return templateSkills[name] !== null && createHash('sha256').update(normalized).digest('hex') !== templateSkills[name]
    })
    skills = modified ? 'modified' : stale ? 'stale' : 'ok'
    if (modified) add('skills-modified')
    if (stale) add('skills-stale')
  }

  let artifacts = 'ok'
  const build = manifest.scripts?.build ?? ''
  const buildChecked = build.includes('check-artifacts') || build.includes('build-all')
  if (!buildChecked) {
    artifacts = 'no-check'
    add('no-artifact-check')
  }
  const clientPath = join(repo, 'lib', 'client.js')
  if (existsSync(clientPath)) {
    const client = readText(clientPath)
    if (client === null || !client.startsWith('window.__ModuleLoader__.load(')) {
      artifacts = 'bad-client'
      add('bad-client-bundle', true)
    }
  }
  if (!existsSync(join(repo, '.github', 'workflows', 'release.yml'))) {
    artifacts = 'no-release'
    add('no-release')
  }
  const prepare = manifest.scripts?.prepare ?? ''
  const monorepo = existsSync(join(repo, 'packages')) && existsSync(join(repo, 'pnpm-workspace.yaml'))
  if (!monorepo && prepare.includes('lefthook install') && !prepare.includes('|| true')) {
    artifacts = 'prepare-fragile'
    add('prepare-fragile')
  }

  const status = git(repo, ['status', '--porcelain'])
  const dirty = status === null ? '-' : String(status === '' ? 0 : status.split('\n').length)

  rows.push({
    repo: basename(repo),
    derived: derived ? 'yes' : '-',
    base,
    lines: lines.size === 0 ? '-' : [...lines].join(','),
    pins,
    markers,
    skills,
    artifacts,
    dirty,
    flags: flags.length === 0 ? '-' : [...new Set(flags)].join(','),
  })
}

const header = ['repo', 'derived', 'base', 'lines', 'pins', 'markers', 'skills', 'artifacts', 'dirty', 'flags']
const widths = header.map(name => Math.max(name.length, ...rows.map(row => String(row[name]).length)))
const line = values => values.map((value, index) => String(value).padEnd(widths[index])).join('  ')
console.log(line(header))
for (const row of rows) console.log(line(header.map(name => row[name])))
console.log(`\nscanned ${rows.length} repos; errors: ${errors.size === 0 ? 'none' : [...errors].join(', ')}; warnings: ${warnings.size === 0 ? 'none' : [...warnings].join(', ')}`)
if (strict && errors.size > 0) process.exit(1)
