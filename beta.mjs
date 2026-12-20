// Run in the index-only beta branch of a full Paper Atlas checkout.
// This command only edits index.json locally. It never pushes or tags.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'

const name = 'dsh-paper-atlas'
const repository = 'https://github.com/HakureiPOI/dsh-paper-atlas'
const file = new URL('index.json', import.meta.url)
const git = (...args) => execFileSync('git', args, { cwd: import.meta.dirname, encoding: 'utf8' }).trim()

// Restrict the channel to two predictable SemVer forms. An ordinary
// release anywhere in this list would override the default shown by DSH.
function order(version) {
  const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)-(beta|rc)\.([1-9]\d*)$/.exec(version)
  assert(match, 'Expected X.Y.Z-beta.N or X.Y.Z-rc.N')
  const key = [match[1], match[2], match[3], match[4] === 'rc' ? 1 : 0, match[5]].map(Number)
  assert(key.every(Number.isSafeInteger), 'Version number out of range')
  return key
}

function newer(a, b) {
  const before = order(b)
  for (const [i, n] of order(a).entries()) {
    if (n !== before[i]) return n > before[i]
  }
  return false
}

export function entry(commit) {
  assert.match(commit, /^[0-9a-f]{40}$/, 'Supply the full commit, not a branch, tag or short SHA')
  assert.equal(git('rev-parse', '--verify', commit + '^{commit}'), commit)
  const manifest = JSON.parse(git('show', commit + ':package.json'))
  assert.equal(manifest.name, name)
  assert(!manifest.private && manifest.engines?.dsh?.trim(), 'Expected a public DSH plugin')
  order(manifest.version)
  const patch = manifest.dsh?.bundle?.patch
  assert(patch, 'Missing DSH bundle')
  git('cat-file', '-e', commit + ':' + patch.replace(/^\.\//, ''))
  const publishTimestamp = Number(git('show', '-s', '--format=%ct', commit))
  assert(Number.isSafeInteger(publishTimestamp) && publishTimestamp > 0 && publishTimestamp < 1e11)
  return {
    version: manifest.version, publishTimestamp,
    source: { type: 'git', url: repository, commit },
    engines: { dsh: manifest.engines.dsh },
  }
}

export function add(versions, next) {
  order(next.version)
  if (versions.length) {
    if (versions[0].source.commit === next.source.commit) return assert.deepEqual(next, versions[0])
    assert(newer(next.version, versions[0].version), 'Bump the prerelease version. Published pins cannot be replaced.')
  }
  versions.unshift(next)
}

export function validate(index, read = entry) {
  assert.equal(index.format, 1)
  assert.equal(index.plugins.length, 1)
  const [plugin] = index.plugins
  assert.equal(plugin.name, name)
  assert.deepEqual(plugin.repository, { url: repository })
  for (const lang of ['en', 'zh']) {
    assert.match(index.title[lang], /Beta/)
    assert.match(plugin.title[lang], /Beta/)
  }
  assert(plugin.versions.length, 'No prereleases')
  let previous
  for (const item of plugin.versions) {
    order(item.version)
    assert.deepEqual(item, read(item.source.commit))
    assert(!previous || newer(previous, item.version), 'Expected unique, descending prereleases')
    previous = item.version
  }
}

if (import.meta.main) {
  const [mode, commit, ...rest] = process.argv.slice(2)
  assert(!rest.length && (mode === '--check' && !commit || mode === '--add' && commit),
    'Use node beta.mjs --check or node beta.mjs --add FULL_COMMIT')
  const index = JSON.parse(readFileSync(file, 'utf8'))
  const versions = index.plugins[0].versions
  if (mode === '--add') {
    assert.equal(git('branch', '--show-current'), 'beta', 'Only edit the beta branch')
    const next = entry(commit)
    assert(git('for-each-ref', '--contains=' + commit, '--format=%(refname)', 'refs/remotes/origin/'),
      'Fetch origin first and verify the plugin commit has been pushed')
    add(versions, next)
  }
  validate(index)
  if (mode === '--add') writeFileSync(file, JSON.stringify(index, null, 2) + '\n')
  console.log(name, versions[0].version, versions[0].source.commit)
}
