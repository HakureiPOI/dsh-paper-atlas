// Release tooling only. The Web client reads index.json directly from the repository.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const repository = 'https://github.com/HakureiPOI/dsh-paper-atlas'
const name = 'dsh-paper-atlas'
const stable = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/

function git(...args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
}

export function release(commit, timestamp, manifest) {
  assert.match(commit, /^[a-f0-9]{40}$/)
  assert(Number.isSafeInteger(timestamp) && timestamp > 0 && timestamp < 1e11, 'Expected Unix seconds')
  assert.equal(manifest.name, name)
  assert(!manifest.private && manifest.dsh?.bundle?.patch, 'Expected a public DSH bundle')
  assert.match(manifest.version, stable, 'Only stable X.Y.Z versions belong in this index')
  assert(manifest.engines?.dsh?.trim(), 'Missing engines.dsh')
  return {
    version: manifest.version,
    publishTimestamp: timestamp,
    source: { type: 'git', url: repository, commit },
    engines: { dsh: manifest.engines.dsh },
  }
}

function newer(a, b) {
  const previous = b.split('.').map(Number)
  for (const [i, part] of a.split('.').map(Number).entries()) {
    if (part !== previous[i]) return part > previous[i]
  }
  return false
}

// Rebuild each entry from its original commit, never from the current working tree.
export function checkIndex(index, readRelease) {
  assert.equal(index.format, 1)
  assert.equal(index.plugins.length, 1)
  const [plugin] = index.plugins
  assert.equal(plugin.name, name)
  assert.deepEqual(plugin.repository, { url: repository })
  assert(plugin.versions.length, 'Missing releases')
  let previous
  for (const item of plugin.versions) {
    assert.deepEqual(item, readRelease(item.source.commit))
    assert(!previous || newer(previous, item.version), 'Expected unique releases in descending version order')
    previous = item.version
  }
  return plugin.versions
}

export function addRelease(versions, next) {
  const current = versions[0]
  if (current.source.commit === next.source.commit) return
  assert(newer(next.version, current.version), 'Bump the version before publishing. Existing releases stay pinned.')
  versions.unshift(next)
}

// A candidate can validate its stable base, but can never be added to the index.
export function checkVersion(current, indexed) {
  const candidate = /^(.+)-rc\.[1-9]\d*$/.exec(current)
  if (!candidate) {
    assert.equal(current, indexed, 'The latest indexed release does not match package.json')
    return
  }
  assert.match(candidate[1], stable)
  assert(newer(candidate[1], indexed), 'The candidate must follow the latest stable release')
}

function main() {
  const mode = process.argv[2]
  assert(['--check', '--add'].includes(mode) && process.argv.length === 3, 'Use npm run market:check or npm run market:add')
  const path = resolve(root, 'index.json')
  const index = JSON.parse(readFileSync(path, 'utf8'))
  const history = new Map(git('log', '--first-parent', '--format=%H %ct', 'HEAD').split('\n').map(line => line.split(' ')))
  const readRelease = commit => {
    assert(history.has(commit), 'Release missing from first-parent history. Use a full checkout of main.')
    const manifest = JSON.parse(git('show', commit + ':package.json'))
    const entry = release(commit, Number(history.get(commit)), manifest)
    git('cat-file', '-e', commit + ':' + manifest.dsh.bundle.patch.replace(/^\.\//, ''))
    return entry
  }
  const versions = checkIndex(index, readRelease)
  if (mode === '--add') {
    assert.equal(git('branch', '--show-current'), 'main', 'Add releases from main only')
    addRelease(versions, readRelease(git('rev-parse', 'HEAD')))
    writeFileSync(path, JSON.stringify(index, null, 2) + '\n')
  } else {
    checkVersion(JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')).version, versions[0].version)
  }
  console.log(name, versions[0].version, versions[0].source.commit)
}

if (import.meta.main) main()
