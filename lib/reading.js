import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { renderPdfPage } from './pdf.js'
import { paragraphs, sourceLanguage, translatePage } from './translation.js'

const compact = s => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
const asSource = text => ({ text, source: sourceLanguage(text) })

// Coordinates always refer to the physical PDF. Never infer positions from
// line numbers in flattened text, especially for papers with multiple columns.
export function passages(text, blocks = []) {
  const plain = compact(text)
  const fromPage = compact(blocks.map(b => b.text).join(' '))
  if (blocks.length && fromPage && fromPage.length >= plain.length * .6 && fromPage.length < 30000) {
    const result = []
    for (const [i, block] of blocks.entries()) {
      for (const part of paragraphs(block.text)) result.push({ ...asSource(part), block: i })
    }
    if (result.length) return result
  }
  const lookup = blocks.map(block => compact(block.text))
  return paragraphs(text).map(part => {
    const row = asSource(part)
    const key = compact(part)
    const i = lookup.findIndex(b => b && (b.includes(key.slice(0, 32)) || (b.length > 16 && key.includes(b.slice(0, 32)))))
    return i < 0 ? row : { ...row, block: i }
  })
}

export function hasPage(paper, n) {
  return Number.isInteger(n) && n > 0 && (paper.pdf ? n <= paper.pageCount : paper.pages.some(p => p.number === n))
}

export class Reading {
  constructor(book) {
    this.book = book
    this.images = new Map()
  }

  check({ paper, page }) {
    const doc = this.book.doc
    if (!doc || doc.paper.id !== paper) throw new Error('论文已切换，请重新打开。')
    if (!hasPage(doc.paper, page)) throw new Error('无效的页码。')
    return doc
  }

  async pdf(input) {
    const doc = this.check(input)
    if (!doc.paper.pdf) throw new Error('请重新导入原始 PDF。')
    const data = await readFile(join(this.book.dir, doc.paper.id, 'source.pdf'))
    if (this.book.doc !== doc) throw new Error('论文已切换。')
    return data
  }

  stopTranslation() {
    this.translating?.abort()
    this.translating = null
  }

  stop() {
    this.drawing?.abort()
    this.stopTranslation()
    this.drawing = null
    this.images.clear()
  }

  async draw(input) {
    const { page } = input
    const cached = this.images.get(page)
    if (cached) {
      this.images.delete(page)
      this.images.set(page, cached)
      return cached
    }
    if (this.drawing?.page === page) return this.drawing.promise
    this.drawing?.abort()
    const ctrl = this.drawing = new AbortController()
    ctrl.page = page
    ctrl.promise = (async () => {
      const bytes = await this.pdf(input)
      ctrl.signal.throwIfAborted()
      const result = await renderPdfPage(bytes, page, ctrl.signal, {
        hideAnnotations: this.book.doc.paper.source.startsWith('https://arxiv.org/abs/'),
      })
      ctrl.signal.throwIfAborted()
      this.images.set(page, result)
      // Bound memory and the size of optional offline illustrations.
      let size = 0, count = 0
      for (const [i, entry] of [...this.images].reverse()) {
        size += entry.image.length
        if (++count > 6 || (i !== page && size > 14 * 1024 * 1024)) this.images.delete(i)
      }
      return result
    })()
    try { return await ctrl.promise } finally { if (ctrl === this.drawing) this.drawing = null }
  }

  async page(input) {
    const doc = this.check(input)
    const { page } = input
    const text = doc.paper.pages.find(p => p.number === page)?.text || ''
    let asset, issue
    if (doc.paper.pdf) {
      try { asset = await this.draw(input) }
      catch (error) {
        if (error.name === 'AbortError') throw error
        issue = error.code === 'ENOENT' ? '找不到本地 PDF，请重新导入同一文件。' :
          '原版渲染失败，请检查 Poppler 安装。仍可阅读提取出的文字。'
      }
    }
    if (doc !== this.book.doc) throw new Error('论文已切换。')
    const rows = passages(text, asset?.blocks)
    const cached = doc.translations?.[page]
    // Use the exact original preserved with each translation after a parser upgrade.
    if (cached && (cached.length !== rows.length || cached.some((r, i) => r[r.source] !== rows[i].text))) {
      rows.splice(0, rows.length, ...cached.map(r => asSource(r[r.source])))
    }
    return { ...asset, issue, rows, translated: cached, language: sourceLanguage(text || rows.map(r => r.text).join(' ')) }
  }

  async translate(input) {
    const doc = this.check(input)
    const { page } = input
    if (doc.translations?.[page]) return doc.translations[page]
    if (!this.book.ai) throw new Error('请先在伴读设置中开启会话模型。')
    if (this.translating?.page === page) return this.translating.promise
    this.translating?.abort()
    const ctrl = this.translating = new AbortController()
    ctrl.page = page
    ctrl.promise = (async () => {
      const { rows } = await this.page(input)
      ctrl.signal.throwIfAborted()
      if (!rows.length) throw new Error('本页没有可翻译的文字，请查看原版。')
      const data = await translatePage(this.book.ctx, this.book.sessionId, doc.paper, page, rows.map(r => r.text), ctrl.signal)
      ctrl.signal.throwIfAborted()
      if (doc !== this.book.doc || !this.book.ai) throw new Error('已停止翻译。')
      doc.translations ??= {}
      doc.translations[page] = data
      this.book.commit()
      return data
    })()
    try { return await ctrl.promise } finally { if (ctrl === this.translating) this.translating = null }
  }

  exportImages() {
    return Object.fromEntries([...this.images].map(([page, { image }]) => [page, image]))
  }
}
