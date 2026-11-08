import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const tag = process.argv[2] ?? ''
const version = tag.replace(/^v/, '')
const root = process.cwd()

const manifests = [
  join(root, 'package.json'),
  ...readdirSync(join(root, 'packages'), { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => join(root, 'packages', entry.name, 'package.json')),
]
const mismatched = manifests.filter(path => JSON.parse(readFileSync(path, 'utf8')).version !== version)
if (mismatched.length > 0) {
  console.error(`tag ${tag} does not match these package versions:`)
  for (const path of mismatched) console.error(`  ${path.replace(`${root}/`, '')}`)
  process.exit(1)
}
console.log(`tag ${tag} matches every package version ${version}`)
