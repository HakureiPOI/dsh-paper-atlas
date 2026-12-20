import { execFileSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'

const files = ['index.js']
for (const dir of ['client', 'lib', 'scripts', 'test']) {
  for (const file of readdirSync(dir, { recursive: true })) {
    if (/\.[cm]?js$/.test(file)) files.push(join(dir, file))
  }
}
for (const file of files) execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' })
console.log('Syntax checked', files.length, 'files')
