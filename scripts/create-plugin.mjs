#!/usr/bin/env node
/** Scaffold a standalone plugin repository from one of the templates. */

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { basename, extname, join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const root = fileURLToPath(new URL('..', import.meta.url))
const templates = { single: 'single-package', mono: 'monorepo' }
const skills = ['dsh-plugin-dev', 'dsh-plugin-publish', 'dsh-plugin-quality']
const skipDirs = new Set(['node_modules', 'lib', 'dist', 'coverage', '.tmp', '.git'])
const skipFiles = new Set(['dev.patch.yml', '.DS_Store'])
const textExtensions = new Set(['.ts', '.tsx', '.js', '.mjs', '.cjs', '.json', '.yml', '.yaml', '.md', '.sh'])

const usage = `usage: node scripts/create-plugin.mjs <target-dir> --template <single|mono> [options]

  --template, -t  single-package (host tool + route + panel) or monorepo (bundle + host + panel)
  --name, -n      package name; defaults to the target directory name. monorepo subpackages become <name>-host and <name>-panel
  --author, -a    author name for package.json and LICENSE; defaults to git config user.name
  --repo, -r      GitHub repository as owner/name; omitted removes repository/homepage/bugs
  --tool          model tool name; defaults to <name>_greet
  --no-install    skip pnpm install and the initial build

Copies the template and the three bundled skills into <target-dir>, rewrites the
package names, tool name, route, CSS prefix, author and repository fields, then
installs dependencies and builds the initial artifacts.`

const options = {
  template: { type: 'string', short: 't' },
  name: { type: 'string', short: 'n' },
  author: { type: 'string', short: 'a' },
  repo: { type: 'string', short: 'r' },
  tool: { type: 'string' },
  'no-install': { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
}

function fail(message) {
  console.error(`create-plugin: ${message}`)
  process.exit(1)
}

function gitUserName() {
  try {
    return execFileSync('git', ['config', 'user.name'], { encoding: 'utf8' }).trim()
  } catch {
    return ''
  }
}

function gitOutput(args, cwd) {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return null
  }
}

function provenanceOf(templateKey, replacements) {
  const status = gitOutput(['status', '--porcelain'], root)
  const skillsHashes = {}
  for (const skill of skills) {
    const content = readFileSync(join(root, '.agents', 'skills', skill, 'SKILL.md'))
    skillsHashes[skill] = createHash('sha256').update(content).digest('hex')
  }
  return {
    schemaVersion: 1,
    template: templateKey,
    templateDir: templates[templateKey],
    source: {
      repository: gitOutput(['remote', 'get-url', 'origin'], root),
      baseCommit: gitOutput(['rev-parse', 'HEAD'], root),
      baseTag: gitOutput(['describe', '--tags', '--match', 'dsh-v*', '--abbrev=0'], root),
      dirty: status === null ? null : status !== '',
    },
    generatedAt: new Date().toISOString(),
    replacements: replacements.map(([from, to]) => ({ from, to })),
    skills: skillsHashes,
  }
}

function normalizeRepository(value) {
  if (value === undefined) return undefined
  const match = value.match(/^(?:https:\/\/github\.com\/|git\+https:\/\/github\.com\/)?([^/\s]+)\/([^/\s#]+?)(?:\.git)?\/?$/)
  if (match === null) fail(`--repo must look like owner/name or https://github.com/owner/name, got ${JSON.stringify(value)}`)
  return `${match[1]}/${match[2]}`
}

function rewriteTextFiles(dir, replacements) {
  let changed = 0
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const path = join(current, entry.name)
      if (entry.isDirectory()) {
        if (!skipDirs.has(entry.name)) walk(path)
        continue
      }
      if (entry.isSymbolicLink()) continue
      if (skipFiles.has(entry.name)) continue
      if (!textExtensions.has(extname(entry.name)) && entry.name !== 'LICENSE') continue
      const before = readFileSync(path, 'utf8')
      let after = before
      for (const [from, to] of replacements) after = after.split(from).join(to)
      if (after !== before) {
        writeFileSync(path, after)
        changed += 1
      }
    }
  }
  walk(dir)
  return changed
}

function rewriteManifest(path, { author, repository }) {
  const manifest = JSON.parse(readFileSync(path, 'utf8'))
  manifest.author = author
  if (repository === undefined) {
    delete manifest.repository
    delete manifest.homepage
    delete manifest.bugs
  } else {
    const url = `https://github.com/${repository}`
    manifest.repository = { type: 'git', url: `git+${url}.git` }
    manifest.homepage = `${url}#readme`
    manifest.bugs = { url: `${url}/issues` }
  }
  writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`)
}

function main() {
  let parsed
  try {
    parsed = parseArgs({ options, allowPositionals: true })
  } catch (error) {
    fail(`${error.message}\n\n${usage}`)
  }
  if (parsed.values.help === true) {
    console.log(usage)
    return
  }
  if (parsed.positionals.length !== 1) fail(`expected one target directory\n\n${usage}`)

  const target = resolve(parsed.positionals[0])
  const templateKey = { single: 'single', 'single-package': 'single', mono: 'mono', monorepo: 'mono' }[parsed.values.template]
  if (templateKey === undefined) fail('--template must be single or mono')
  const source = join(root, templates[templateKey])

  const name = parsed.values.name ?? basename(target)
  if (!/^[a-z0-9][a-z0-9._-]*$/.test(name)) fail(`package name ${JSON.stringify(name)} must be lowercase npm-style (letters, digits, dot, dash, underscore); pass --name`)
  const author = parsed.values.author ?? gitUserName()
  if (author === '') fail('no --author given and git config user.name is empty')
  const repository = normalizeRepository(parsed.values.repo)
  const tool = parsed.values.tool ?? `${name.replace(/^dsh-plugin-/, '').replace(/^dsh-/, '').replace(/[^a-z0-9]+/g, '_')}_greet`

  if (existsSync(target) && (!statSync(target).isDirectory() || readdirSync(target).length > 0)) fail(`${target} already exists and is not empty`)

  const replacements = [
    ['dsh-plugin-template-monorepo', name],
    ['dsh-plugin-template-host', `${name}-host`],
    ['dsh-plugin-template-panel', `${name}-panel`],
    ['dsh-plugin-template', name],
    ['template_greet', tool],
    ['template-host', `${name}-host`],
    ['template-panel', `${name}-panel`],
    ['Zephyruston', author],
  ]

  mkdirSync(target, { recursive: true })
  cpSync(source, target, {
    recursive: true,
    verbatimSymlinks: true,
    filter: src => !skipDirs.has(basename(src)) && !skipFiles.has(basename(src)) && !src.endsWith('.tsbuildinfo'),
  })
  for (const skill of skills) {
    cpSync(join(root, '.agents', 'skills', skill), join(target, '.agents', 'skills', skill), { recursive: true })
  }

  const rewritten = rewriteTextFiles(target, replacements)
  rewriteManifest(join(target, 'package.json'), { author, repository })
  const provenance = provenanceOf(templateKey, replacements)
  writeFileSync(join(target, '.dsh-template.json'), `${JSON.stringify(provenance, null, 2)}\n`)

  execFileSync('git', ['init', '-q'], { cwd: target })

  if (parsed.values['no-install'] !== true) {
    console.log(`installing dependencies in ${target}`)
    try {
      execFileSync('pnpm', ['install'], { cwd: target, stdio: 'inherit' })
    } catch (error) {
      fail(`pnpm install failed in ${target}; fix the error or rerun with --no-install\n${error.message}`)
    }
    console.log('building the initial artifacts')
    try {
      execFileSync('pnpm', ['run', 'build'], { cwd: target, stdio: 'inherit' })
    } catch (error) {
      fail(`pnpm run build failed in ${target}\n${error.message}`)
    }
  }

  console.log(`
created ${target} from ${templates[templateKey]}
  package   ${name}
  tool      ${tool}
  author    ${author}
  repo      ${repository ?? '(repository fields removed)'}
  template  ${templateKey} (${provenance.source.baseTag ?? provenance.source.baseCommit ?? 'unversioned'})
  rewrote   ${rewritten} files

next:
  cd ${target}
  git add -A && git commit -m "chore: bootstrap from the plugin template"
  pnpm run check --full
  pnpm run register web     # web profile; or: pnpm run sandbox
  pnpm run register desktop # Desktop managed profile (quit Desktop first)

The example greeting feature, its tests and the locale copy still describe the
template; replace them with your own before publishing.`)
}

try {
  main()
} catch (error) {
  fail(error instanceof Error ? error.message : String(error))
}
