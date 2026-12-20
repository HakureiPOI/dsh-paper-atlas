import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import manifest from '../package.json' with { type: 'json' }

// Inspect a real pack, including npm's automatic files and ignore rules.
const dest = mkdtempSync(join(tmpdir(), 'atlas-pack-'))
try {
  const [pkg] = JSON.parse(execFileSync(process.execPath, [
    process.env.npm_execpath, 'pack', '--offline', '--ignore-scripts', '--json', '--pack-destination', dest,
  ], { encoding: 'utf8' }))
  assert.equal(pkg.version, manifest.version)
  const paths = new Set(pkg.files.map(file => file.path))
  const expected = new Set(['README.md', 'package.json', 'cordis.patch.yml', 'index.js',
    'lib/vendor/pdfium/pdfium.wasm', 'lib/vendor/pdfium/LICENSE.md',
    'lib/vendor/pdfium/THIRD_PARTY_NOTICES.md', 'lib/vendor/pdfium/README.md',
    'lib/vendor/temml/LICENSE', 'lib/vendor/temml/README.md'])
  for (const dir of ['client', 'lib']) {
    for (const file of readdirSync(dir, { recursive: true })) {
      if (/\.m?js$/.test(file)) expected.add(dir + '/' + file.replaceAll('\\', '/'))
    }
  }
  assert.deepEqual(paths, expected, 'The tarball must contain only the plugin runtime, manifest, README and vendor notices')
  for (const file of [manifest.main, ...Object.values(manifest.exports), manifest.dsh.bundle.patch]) {
    assert(paths.has(file.slice(2)), 'Missing entry point ' + file)
  }
  console.log(pkg.filename, paths.size, 'files,', pkg.size, 'bytes packed,', pkg.unpackedSize, 'bytes unpacked')
} finally {
  rmSync(dest, { recursive: true, force: true })
}
