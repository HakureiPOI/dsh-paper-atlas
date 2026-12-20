// Build a bilingual teaching example using only the project fixture. No DSH
// profile, browser, model or user export is involved in release builds.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Notebook } from '../lib/notebook.js'
import { renderHtml } from '../lib/export.js'
import { bilingual, guide } from './fixture/lesson.mjs'

const home = mkdtempSync(join(tmpdir(), 'atlas-example-'))
const book = new Notebook({}, home, 'example')
try {
  const data = readFileSync(new URL('./fixture/lora.pdf', import.meta.url), 'base64')
  await book.open({ kind: 'pdf', data, name: 'lora.pdf', scope: 'off' })
  const { paper, layout } = book.doc
  const pairs = new Map(bilingual.map(([zh, en]) => [en, { en, zh, source: 'en' }]))
  const rows = layout.pages[0].rows
  const translations = rows.map(row => pairs.get(row.text))
  assert.equal(translations.filter(Boolean).length, bilingual.length, 'Incomplete demo translation')
  const lesson = guide({ pages: paper.pages })
  lesson.questions = lesson.questions.map(item => item.question)
  assert(lesson.quiz?.length)
  await book.reading.image({ paper: paper.id, page: 1 })
  const html = renderHtml({ ...book.doc, guide: lesson, translations: { 1: translations } },
    { pageImages: book.reading.exportImages() })
  assert(html.includes('id="rank"') && html.includes('data:image/png;base64,'))
  mkdirSync('dist', { recursive: true })
  writeFileSync('dist/lora.html', html)
} finally {
  book.dispose()
  rmSync(home, { recursive: true, force: true })
}
