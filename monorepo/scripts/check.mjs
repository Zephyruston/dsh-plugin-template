import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

const root = process.cwd()
const stampPath = join(root, '.tmp', 'check.stamp')
const index = join(root, '.tmp', 'check-index')
const logs = join(root, '.tmp', 'check-logs')
const stampTtlMin = 60

const full = process.argv.includes('--full')

function fingerprint() {
  try {
    mkdirSync(join(root, '.tmp'), { recursive: true })
    rmSync(index, { force: true })
    execFileSync('git', ['add', '-A', '--', '.'], { cwd: root, env: { ...process.env, GIT_INDEX_FILE: index } })
    const tree = execFileSync('git', ['write-tree'], { cwd: root, env: { ...process.env, GIT_INDEX_FILE: index }, encoding: 'utf8' }).trim()
    return tree === '' ? undefined : tree
  } catch {
    return undefined
  } finally {
    rmSync(index, { force: true })
  }
}

function stampFresh() {
  if (!existsSync(stampPath)) return false
  const ageMs = Date.now() - statSync(stampPath).mtimeMs
  return ageMs < stampTtlMin * 60_000
}

if (fingerprint() === undefined) {
  console.error('==> check: cannot fingerprint the worktree')
  process.exit(1)
}
const before = fingerprint()
if (!full && before !== undefined && existsSync(stampPath) && readFileSync(stampPath, 'utf8').trim() === before && stampFresh()) {
  console.log(`==> check: worktree unchanged since the last green gate — skipping. Run 'pnpm run check --full' to force a full run.`)
  process.exit(0)
}

rmSync(logs, { recursive: true, force: true })
mkdirSync(logs, { recursive: true })

const gates = [
  { name: 'lint', command: 'pnpm', args: ['run', 'lint'] },
  { name: 'typecheck', command: 'pnpm', args: ['run', 'typecheck'] },
  { name: 'duplication', command: 'pnpm', args: ['run', 'duplication'] },
  { name: 'manifest', command: 'pnpm', args: ['run', 'manifest'] },
  { name: 'test', command: 'pnpm', args: ['test'] },
]

console.log('==> check: lint, typecheck, duplication, manifest and tests in parallel')
const failed = []
await Promise.all(
  gates.map(
    gate =>
      new Promise(resolve => {
        const log = openSync(join(logs, `${gate.name}.log`), 'w')
        try {
          execFileSync(gate.command, gate.args, { cwd: root, stdio: ['ignore', log, log] })
          console.log(`[check] ${gate.name} ok`)
        } catch {
          console.log(`[check] ${gate.name} FAILED (log: .tmp/check-logs/${gate.name}.log)`)
          failed.push(gate.name)
        } finally {
          closeSync(log)
          resolve()
        }
      }),
  ),
)

if (failed.length > 0) {
  console.error(`[check] gate failed: ${failed.join(', ')}; full logs in .tmp/check-logs/`)
  process.exit(1)
}

const after = fingerprint()
if (before === undefined || after === undefined || before !== after) {
  console.error('==> check: the worktree changed while the gate ran — re-run before committing.')
  process.exit(1)
}

writeFileSync(stampPath, `${after}\n`)
console.log('==> check passed: lint, typecheck, duplication and tests (logs in .tmp/check-logs/)')
