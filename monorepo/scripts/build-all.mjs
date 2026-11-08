import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const packages = ['host', 'panel']
const noEmit = process.argv.includes('--noEmit')
const tsc = join(root, 'node_modules', '.bin', 'tsc')
const node = process.execPath

const run = (cwd, command, args) => {
  const label = `${command.split(/[\\/]/).pop()} ${args.join(' ')}`
  console.log(`[${cwd.replace(`${root}/`, '')}] ${label}`)
  execFileSync(command, args, { cwd, stdio: 'inherit' })
}

const checkSyntax = (dir, file) => {
  run(dir, node, ['--check', file])
}

for (const name of packages) {
  const dir = join(root, 'packages', name)
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  const emit = noEmit ? ['--noEmit'] : []
  run(dir, tsc, ['-p', 'tsconfig.json', ...emit])
  if (pkg.dsh?.client === undefined) {
    if (!noEmit) checkSyntax(dir, join('lib', 'index.js'))
    continue
  }
  run(dir, tsc, ['-p', 'tsconfig.client.json', ...emit])
  if (noEmit) continue
  run(dir, node, [join(root, 'scripts', 'build-client.mjs')])
  const client = readFileSync(join(dir, 'lib', 'client.js'), 'utf8')
  if (!client.startsWith('window.__ModuleLoader__.load(')) {
    throw new Error(`${name}: lib/client.js does not start with __ModuleLoader__.load`)
  }
  checkSyntax(dir, join('lib', 'index.js'))
  checkSyntax(dir, join('lib', 'client.js'))
}
