import assert from 'node:assert/strict'
import test from 'node:test'
import index from './index.json' with { type: 'json' }
import { add, entry, validate } from './beta.mjs'

const [plugin] = index.plugins
const current = plugin.versions[0]
const item = (version, id) => ({
  ...current, version, source: { ...current.source, commit: id.repeat(40) },
})

test('published Beta versions all match the corresponding plugin commits', () => {
  validate(index)
  assert.equal(plugin.name, 'dsh-paper-atlas')
  assert.match(plugin.icon, /^data:image\/svg\+xml;base64,/)
  assert.equal(plugin.homepage, 'https://github.com/HakureiPOI/dsh-paper-atlas/tree/beta#readme')
  assert.throws(() => entry('main'))
  assert.throws(() => entry('b94858f'))
})

test('stable releases, loose versions and other prerelease formats are not listed', () => {
  for (const v of ['1.0.1', '1.0.1-alpha.1', '1.0.1-rc', '1.0.1-beta.01', '01.0.1-rc.1', '1.0.1-rc.0', 'v1.0.1-beta.1']) {
    assert.throws(() => add([], item(v, 'a')))
  }
})

test('numeric order across betas and RCs, idempotence, no downgrade or retargeting', () => {
  const list = []
  const sequence = ['1.0.1-beta.9', '1.0.1-beta.10', '1.0.1-rc.1', '1.0.1-rc.2', '1.0.1-rc.10', '1.0.2-beta.1']
  for (const [i, version] of sequence.entries()) {
    const next = item(version, String(i))
    add(list, next)
    add(list, next)
    assert.throws(() => add(list, item(version, 'c')))
    assert.throws(() => add(list, item('1.0.0-rc.11', 'd')))
  }
  assert.deepEqual(list.map(v => v.version), sequence.toReversed())
})

test('rejects duplicated entries, mixed channels, changed pins or incompatible metadata', () => {
  const check = versions => validate({ ...index, plugins: [{ ...plugin, versions }] }, () => current)
  assert.throws(() => check([]))
  assert.throws(() => check([current, current]))
  assert.throws(() => check([{ ...current, version: '1.0.0' }]))
  assert.throws(() => check([{ ...current, publishTimestamp: 0 }]))
  assert.throws(() => check([{ ...current, engines: { dsh: '*' } }]))
  assert.throws(() => check([{ ...current, source: { ...current.source, url: 'https://example.com' } }]))
})
