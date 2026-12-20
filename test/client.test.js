import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, basename, join } from 'node:path'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import manifest from '../package.json' with { type: 'json' }

test('the exported DSH client loads all sibling chunks with explicit dependencies', () => {
  const entry = join(import.meta.dirname, '..', manifest.exports['./client'])
  const modules = new Map()
  for (const file of readdirSync(dirname(entry))) {
    const load = mod => {
      assert.equal(mod.id, manifest.name)
      if (file !== basename(entry)) assert.match(file, /^client\.[a-zA-Z0-9][a-zA-Z0-9._-]*\.js$/)
      assert.equal(mod.chunk, file === basename(entry) ? undefined : file)
      modules.set('./' + file, mod)
    }
    runInNewContext(readFileSync(join(dirname(entry), file), 'utf8'), { window: { __ModuleLoader__: { load } } })
  }
  const cache = new Map()
  function load(id) {
    if (id === 'react') return {}
    if (cache.has(id)) return cache.get(id)
    const mod = modules.get(id)
    assert(mod, 'Missing client module ' + id)
    const used = new Set()
    const value = mod.factory(dep => {
      if (dep !== 'react') used.add(dep)
      return load(dep)
    })
    assert.deepEqual(used, new Set(mod.deps), 'Incorrect dependency list in ' + id)
    cache.set(id, value)
    return value
  }
  const plugin = load('./' + basename(entry))
  assert.equal(plugin.name, manifest.name)
  assert.equal(typeof plugin.apply, 'function')
  assert.equal(cache.size, modules.size)
})
