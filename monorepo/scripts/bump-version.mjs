import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const version = process.argv[2]
if (version === undefined || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
  console.error('usage: node scripts/bump-version.mjs <version>   e.g. 0.1.1 or 0.2.0-beta.1')
  process.exit(1)
}

const paths = [
  join(root, 'package.json'),
  ...['host', 'panel'].map(name => join(root, 'packages', name, 'package.json')),
]
for (const path of paths) {
  const manifest = JSON.parse(readFileSync(path, 'utf8'))
  manifest.version = version
  writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`)
  console.log(`${path.replace(`${root}/`, '')} -> ${version}`)
}
