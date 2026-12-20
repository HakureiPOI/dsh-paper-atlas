import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'

let helpers
runInNewContext(readFileSync(new URL('../client/client.history.js', import.meta.url), 'utf8'), {
  window: { __ModuleLoader__: { load(module) { helpers = module.factory() } } },
})

const p = i => ({ number: 1, i, mode: 'pair', zoom: 130, lang: 'both', offsets: { text: .3 } })

test('zoomed original follows the visible column for reading, bookmarks and excerpts', () => {
  const box = (x, y) => ({ x, y, w: .4, h: .25 })
  const rows = [{ boxes: [box(.05, .1)] }, { boxes: [box(.05, .4)] },
    { crop: box(.55, .1) }, { boxes: [box(.55, .4)] }]
  assert.equal(helpers.rowAt(rows, .2, 0, 1), 0)
  assert.equal(helpers.rowAt(rows, .2, .53, 1), 2)
  assert.equal(helpers.rowAt(rows, .6, .53, 1), 3)
  assert.equal(helpers.rowAt(rows, .8, 0, .45), 1)
  assert.equal(helpers.rowAt([], .5, 0, 1), 0)
})

test('history snapshots follow jumps, scroll changes the return point, a new branch clears forward', () => {
  const log = helpers.trail()
  const origin = p(1), afterScroll = p(12)
  log.jump(origin, p(5))
  assert.equal(log.travel(afterScroll, -1), origin)
  assert.equal(log.travel(origin, 1), afterScroll)
  log.travel(afterScroll, -1)
  log.jump(origin, p(7))
  assert.equal(log.travel(p(7), 1), undefined)
  assert.equal(log.travel(p(7), -1), origin)
  assert.equal(log.travel(origin, -1), undefined)
})

test('incremental search coalesces, repeated targets do not fill the stack and history is bounded', () => {
  const log = helpers.trail(), group = {}
  log.jump(p(1), p(1))
  log.jump(p(1), p(2), group)
  log.jump(p(2), p(7), group)
  assert.equal(log.back.length, 1)
  assert.equal(log.travel(p(7), -1).i, 1)
  for (let i = 0; i < 101; ++i) log.jump(p(i), p(i + 1))
  assert.equal(log.back.length, 80)
  assert.equal(log.forward.length, 0)
})

test('discard out-of-range bookmarks but allow scanned pages', () => {
  const pages = [{ number: 1, rows: [{}, {}] }, { number: 3, rows: [] }]
  assert.equal(helpers.valid(pages, p(1)), true)
  for (const pos of [null, p(-1), p(1.5), p(2), { number: 2, i: 0 }]) {
    assert.equal(helpers.valid(pages, pos), false)
  }
  assert.equal(helpers.valid(pages, { number: 3, i: 0 }), true)
})
