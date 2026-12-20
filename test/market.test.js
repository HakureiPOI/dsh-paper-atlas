import test from 'node:test'
import assert from 'node:assert/strict'
import { addRelease, checkIndex, checkVersion, release } from '../scripts/market.js'
import index from '../index.json' with { type: 'json' }
import manifest from '../package.json' with { type: 'json' }

const [plugin] = index.plugins
const entry = (version, digit) => release(digit.repeat(40), 1797730774, { ...manifest, version })

test('Discover lists Paper Atlas with a portable icon and fixed Git install sources', () => {
  assert.equal(plugin.name, manifest.name)
  assert.equal(plugin.repository.url, 'https://github.com/HakureiPOI/dsh-paper-atlas')
  for (const language of ['en', 'zh']) {
    assert(index.title[language] && plugin.title[language] && plugin.description[language])
  }
  const [format, content] = plugin.icon.split(',')
  assert.equal(format, 'data:image/svg+xml;base64')
  const icon = Buffer.from(content, 'base64')
  assert(icon.length <= 32768 && icon.toString().startsWith('<svg'))
  checkIndex(index, commit => {
    const { version, publishTimestamp, engines } = plugin.versions.find(v => v.source.commit === commit)
    return release(commit, publishTimestamp, { ...manifest, version, engines })
  })
  assert.equal(new Set(plugin.versions.map(v => v.source.commit)).size, plugin.versions.length)
})

test('adding a stable release preserves old pins, sorts numerically and rejects retargeting', () => {
  const old = entry('0.9.0', 'a')
  const next = entry('0.10.0', 'b')
  const versions = [old]
  addRelease(versions, next)
  addRelease(versions, next)
  assert.throws(() => addRelease(versions, entry('0.10.0', 'c')))
  assert.throws(() => addRelease(versions, old))
  assert.deepEqual(versions, [next, old])
})

test('a non-release build, wrong package or missing bundle cannot be published', () => {
  for (const version of ['v1.0.0', '1.0.0-rc.1', '1.0', '01.0.0']) assert.throws(() => entry(version, 'a'))
  const commit = 'a'.repeat(40)
  for (const override of [{ name: 'other' }, { private: true }, { dsh: {} }, { engines: {} }]) {
    assert.throws(() => release(commit, 1797730774, { ...manifest, version: '1.0.0', ...override }))
  }
  assert.throws(() => release('main', 1797730774, manifest))
  assert.throws(() => release(commit, 1797730774000, manifest))
})

test('index checks reject duplicates, redirected sources and mismatched Git metadata', () => {
  const current = entry('1.0.0', 'a')
  const check = versions => checkIndex({ ...index, plugins: [{ ...plugin, versions }] }, () => current)
  assert.throws(() => check([current, current]))
  assert.throws(() => check([{ ...current, publishTimestamp: 1 }]))
  assert.throws(() => check([{ ...current, engines: { dsh: '*' } }]))
  assert.throws(() => check([{ ...current, source: { ...current.source, url: 'https://example.org' } }]))
})

test('candidate builds validate against the existing stable index without becoming releases', () => {
  checkVersion('1.0.0-rc.1', '0.9.0')
  checkVersion('0.9.0', '0.9.0')
  for (const version of ['0.9.0-rc.1', '1.0.0-rc.01', '1.0.0-dev', '1.0.0', '01.0.0-rc.1']) {
    assert.throws(() => checkVersion(version, '0.9.0'))
  }
})
