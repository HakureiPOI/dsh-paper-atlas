import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

let sectionTree
runInNewContext(readFileSync(new URL('../client/client.index.js', import.meta.url), 'utf8'), {
  window: { __ModuleLoader__: { load(module) { sectionTree = module.factory(() => ({})).sectionTree } } },
})
const heading = level => ({ kind: 'heading', level })
const page = (number, ...rows) => ({ number, rows })
const title = { kind: 'title' }, body = { kind: 'body' }

test('a fold ends at its next peer, not at a page break or a skipped heading level', () => {
  const tree = sectionTree([
    page(1, title, heading(1), body, heading(3)),
    page(2, body, { kind: 'figure' }),
    page(3),
    page(4, body, heading(2), body, heading(1), body),
  ])
  const subsection = tree.restore(['1-3'])
  assert.equal(tree.count, 4)
  assert.deepEqual([...tree.subsections], ['1-3', '4-1'])
  for (const id of ['2-0', '2-1', '3-0', '4-0']) assert.equal(tree.cover(id, subsection).id, '1-3')
  for (const id of ['1-2', '1-3', '4-1', '4-2']) assert.equal(tree.cover(id, subsection), undefined)
  assert.equal(tree.cover('1-3', tree.branches).id, '1-1')
  assert.equal(tree.cover('2-0', tree.branches).id, '1-1')
  assert.equal(tree.cover('4-2', tree.branches).id, '1-1')
  assert.equal(tree.cover('4-3', tree.branches), undefined)
})

test('revealing a target opens only its own path, including a targeted heading', () => {
  const tree = sectionTree([page(1, title, heading(1), heading(2), body, heading(3), body, heading(2), body)])
  const all = tree.branches
  assert.equal(tree.reveal('1-0', all), all)
  assert.deepEqual([...tree.reveal('1-5', all)], ['1-6'])
  assert.deepEqual([...tree.reveal('1-2', all)], ['1-4', '1-6'])
  assert.equal(all.size, 4)
})

test('titles, empty headings, stale saved IDs and malformed preferences are never foldable', () => {
  const tree = sectionTree([page(1, title, heading(1), heading(1), body, title, body, heading(1))])
  assert.equal(tree.count, 3)
  assert.deepEqual([...tree.branches], ['1-2'])
  assert.deepEqual([...tree.restore(['1-0', '1-1', '1-2', '1-2', '7-0'])], ['1-2'])
  assert.equal(tree.restore({ id: '1-2' }).size, 0)
  assert.equal(tree.cover('1-5', tree.branches), undefined)
  assert.equal(sectionTree([page(1, title, body, body)]).branches.size, 0)
})
