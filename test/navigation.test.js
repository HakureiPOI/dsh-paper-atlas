import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'

let helpers
runInNewContext(readFileSync(new URL('../client.history.js', import.meta.url), 'utf8'), {
  window: { __ModuleLoader__: { load(module) { helpers = module.factory() } } },
})

const p = i => ({ number: 1, i, mode: 'pair', zoom: 130, lang: 'both', offsets: { text: .3 } })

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
