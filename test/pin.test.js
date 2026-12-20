import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'

let pins
runInNewContext(readFileSync(new URL('../client/client.pin.js', import.meta.url), 'utf8'), {
  window: { __ModuleLoader__: { load(module) { pins = module.factory(() => ({})) } } },
})

test('dragged and resized pins stay inside the available stage, even on a narrow sidebar', () => {
  const boxes = [{}, { x: 1900, y: 1500, w: 700, h: 880 }, { x: -900, y: -600, w: 130, h: 40 }]
  for (const [width, height] of [[1440, 860], [290, 350], [385, 205]]) {
    for (const box of boxes) {
      for (const collapsed of [false, true]) {
        const r = pins.bounds(width, height, box, collapsed)
        assert.ok(r.left >= 8 && r.top >= 8)
        assert.ok(r.width + r.left <= width - 8 && r.height + r.top <= height - 8)
        assert.equal(r.height <= 44, collapsed)
      }
    }
  }
})

test('narrowing the reader leaves the saved floating window geometry intact', () => {
  const box = { x: 400, y: 120, w: 460, h: 410 }
  const wide = pins.bounds(1200, 800, box, false)
  const narrow = pins.bounds(360, 760, box, false)
  assert.equal(narrow.width, 344)
  assert.equal(narrow.left, 8)
  assert.equal(wide.left, 400)
  assert.equal(wide.width, 460)
  assert.deepEqual(pins.bounds(1200, 800, box, false), wide)
})
