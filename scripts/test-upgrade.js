// Exercise the released writer and the working tree reader against the same
// disposable DSH home. No installed plugin, model, PDF tools or remote fetch.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = resolve(import.meta.dirname, '..')
const baseline = 'eff39aa404280642f3356b6cf0130f076e7efbe3'
const session = 'upgrade-reader'
const read = path => readFileSync(path, 'utf8')
const json = path => JSON.parse(read(path))

async function releasedNotebook(temp) {
  const output = join(temp, 'release.tar')
  const release = join(temp, 'release')
  mkdirSync(release)
  execFileSync('git', ['archive', '--format=tar', '--output=' + output, baseline, 'lib', 'package.json'], {
    cwd: root, stdio: 'inherit', env: { ...process.env, GIT_NO_LAZY_FETCH: '1' },
  })
  execFileSync('tar', ['-xf', output, '-C', release], { stdio: 'inherit' })
  assert.equal(json(join(release, 'package.json')).version, '0.9.0')
  return (await import(pathToFileURL(join(release, 'lib/notebook.js')))).Notebook
}

async function check(temp) {
  const home = join(temp, 'home')
  process.env.DSH_HOME = home
  let requests = 0, calls = 0
  globalThis.fetch = () => { requests++; throw Error('Unexpected network request') }

  // A fixed response exercises the real 0.9.0 translation cache and usage writer.
  const ctx = {
    agents: { get: () => ({ model: { current: () => ({ provider: 'fixture', model: 'offline' }) } }) },
    llm: {
      async prepareCall(config) {
        assert.equal(++calls, 1, 'Only the 0.9.0 fixture translation may run')
        return { config, async *stream() {
          const translations = [{ id: 0, text: '屋顶微风记录' }, { id: 1, text: '西侧风向标在正午转动了两次。' }]
          yield { type: 'usage', usage: { inputTokens: 32, outputTokens: 16 } }
          yield { type: 'text-delta', index: 0, text: JSON.stringify({ translations }) }
          yield { type: 'finish', reason: { kind: 'stop' } }
        } }
      },
    },
  }
  const Released = await releasedNotebook(temp)
  const old = new Released(ctx, home, session)
  await old.open({ kind: 'text', data: 'Rooftop Breeze Log\n\nThe west vane turned twice at noon.\f东侧的风向标没有转动。',
    scope: 'paper', auto: true, smart: false })
  const paper = old.doc.paper.id
  const original = join(old.dir, paper)
  const md = join(original, 'notes.md')
  const page = { paper, page: 1 }
  old.update({ action: 'save', paper, origin: 'manual', title: '对照记录', body: '明天复测。' })
  old.capture({ turn: 1, seq: 9, question: '[PaperAtlas:' + paper + ':p2] 东侧有变化吗？',
    answer: '没有观察到转动。', createdAt: Date.now() })
  await old.annotate({ ...page, source: 'text', i: 1, start: 4, end: 13, quote: 'west vane', color: 'mint', comment: '西侧测点' })
  old.update({ action: 'save-term', paper, en: 'vane', zh: '风向标' })
  const translation = await old.models.plan({ task: 'translate', ...page })
  await old.reading.translate({ action: 'translate', ...page, consent: translation.consent })
  const grant = await old.models.plan({ task: 'enable-notes', paper })
  old.update({ action: 'enable-notes', paper, limit: 5, consent: grant.consent })
  const pending = await old.models.plan({ task: 'analyze', paper })
  assert.equal(old.view().allowance, 5)
  old.dispose()
  appendFileSync(md, '\n现场补记，屋顶入口当时关闭。\n')
  const edited = read(md)
  const saved = json(join(original, 'state.json'))
  const usage = json(join(original, 'usage.json'))
  assert.equal(saved.notes.length, 2)
  assert.equal(saved.notes[0].origin, 'manual')
  assert.equal(saved.notes[1].page, 2)
  assert.equal(saved.translations[1][1].zh, '西侧风向标在正午转动了两次。')
  assert.equal(usage.translation.input, 32)

  const { Notebook } = await import('../lib/notebook.js')
  const current = new Notebook(ctx, home, session)
  await current.indexArticle()
  const first = current.view()
  assert.equal(first.scope, 'paper')
  assert.equal(first.auto, true)
  assert.equal(first.smart, false)
  assert.equal(first.allowance, 0)
  assert.equal(first.noteAI, false)
  assert.throws(() => current.update({ action: 'analyze', paper, consent: pending.consent }), /确认/)
  assert.deepEqual(first.usage, usage)
  for (const field of ['paper', 'guide', 'notes', 'annotations', 'terms', 'translations']) {
    assert.deepEqual(first.doc[field], saved[field], field)
  }
  assert.deepEqual((await current.reading.page(page)).translated, saved.translations[1])
  assert.equal(read(md), edited)
  const body = '明天复测，并记录两个测点的间距。'
  current.update({ action: 'save', paper, id: saved.notes[0].id, title: saved.notes[0].title, body })
  await current.annotate({ ...saved.annotations[0], paper, comment: '西侧测点已核对' })
  current.update({ action: 'settings', scope: 'off' })
  current.dispose()

  const reopened = new Notebook(ctx, home, session)
  await reopened.indexArticle()
  const after = reopened.view()
  assert.equal(after.scope, 'off')
  assert.equal(after.noteAI, false)
  assert.deepEqual(after.usage, usage)
  assert.deepEqual(after.doc.notes, [{ ...saved.notes[0], body }, saved.notes[1]])
  assert.deepEqual(after.doc.annotations, [{ ...saved.annotations[0], revision: 2, comment: '西侧测点已核对' }])
  assert.deepEqual(after.doc.terms, saved.terms)
  assert.deepEqual(after.doc.translations, saved.translations)
  assert.equal(after.doc.externalEdit, true)
  assert.equal(read(md), edited)
  const dir = join(reopened.dir, paper)
  assert.ok(read(join(dir, 'notes.generated.md')).includes(body))
  assert.ok(read(join(dir, 'notes.html')).includes(body))
  if (process.platform !== 'win32') {
    const files = ['notes.md', 'notes.generated.md', 'notes.html', 'state.json', 'usage.json']
    for (const path of [reopened.key, reopened.dir, dir, ...files.map(file => join(dir, file))]) {
      assert.equal(statSync(path).mode & 0o077, 0, path)
    }
  }
  reopened.dispose()
  assert.equal(requests, 0)
  assert.equal(calls, 1)
}

const temp = mkdtempSync(join(tmpdir(), 'paper-atlas-upgrade-'))
try {
  await check(temp)
  console.log('Paper Atlas 0.9.0 → ' + json(join(root, 'package.json')).version + ' (working tree) upgrade and reopen passed')
} finally {
  rmSync(temp, { recursive: true, force: true })
}
