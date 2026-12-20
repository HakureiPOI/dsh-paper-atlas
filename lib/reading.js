import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { renderPdfPage } from './pdf.js'
import { linkBoxes, pdfWords } from './link-boxes.js'
import { chapters, recordCall, startLog } from './translation-center.js'
import { glossaryFor, paragraphs, sourceLanguage, translateArticle, translatePage } from './translation.js'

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
    this.pending = new Map()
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
    // A published translation can replace the state object while the same
    // physical PDF is in flight. Only a different paper invalidates it.
    if (this.book.doc?.paper !== doc.paper) throw new Error('论文已切换。')
    return data
  }

  chapters(doc) {
    if (this.stats?.layout !== doc.layout || this.stats?.pairs !== doc.translations) {
      this.stats = { layout: doc.layout, pairs: doc.translations, value: chapters(doc) }
    }
    return this.stats.value
  }

  glossary(doc) {
    const refs = [doc.layout, doc.translations, doc.terms, doc.learnedTerms]
    if (!this.termCache || refs.some((item, i) => this.termCache.refs[i] !== item)) {
      this.termCache = { refs, value: glossaryFor(doc) }
    }
    return this.termCache.value
  }

  checkArticle(doc, { chapter, replace = false, refreshTerms = false }) {
    if (typeof replace !== 'boolean' || replace && !chapter) throw new Error('重译前请选择章节。')
    if (typeof refreshTerms !== 'boolean' || refreshTerms && chapter !== undefined) throw new Error('更新术语与章节翻译请分开执行。')
    if (chapter !== undefined && !this.chapters(doc).some(c => c.id === chapter)) throw new Error('章节已变化，请刷新。')
  }

  startArticle(input) {
    const book = this.book
    const doc = this.check({ paper: input.paper, page: book.doc?.layout?.pages[0]?.number })
    this.checkArticle(doc, input)
    const { chapter, replace = false, refreshTerms = false } = input
    if (this.article && (chapter || refreshTerms)) throw new Error('请先暂停当前翻译。')
    if (refreshTerms && !this.glossary(doc).conflicts) throw new Error('没有需要更新的译文。')
    const replacing = replace || refreshTerms
    if (this.article || doc.translated && !replacing) return
    const { route, profile, maxRepairs } = book.models.take(input)
    if (!doc.layout.characters) throw new Error('没有可翻译的文字，请查看原版。')
    this.stopTranslation()
    const ctrl = this.article = new AbortController()
    const log = startLog(doc, chapter, replacing)
    if (refreshTerms) log.job.refreshTerms = true
    this.progress = { ...log.job, done: 0, total: 0 }
    let learned = doc.learnedTerms || []
    book.touch()
    const current = () => this.article === ctrl && book.doc === doc && !ctrl.signal.aborted
    // A single background job owns the paper. Scrolling, re-rendering and
    // switching display languages never start, cancel or reorder its requests.
    translateArticle(book.ctx, book.sessionId, doc.paper, doc.layout.pages, {
      chapter, replace, profile, maxRepairs,
      onCall: info => {
        if (!current() || !book.models.check(route)) throw new Error('已停止翻译。')
        const report = recordCall(log, info)
        const account = book.models.start(info.repairing ? 'repairs' : 'translation', route)
        return usage => { if (current()) { report(usage); account(usage) } }
      },
      signal: ctrl.signal, translations: doc.translations || {},
      terms: doc.terms, refreshTerms,
      onTerms: list => {
        const unique = new Map([...learned, ...list].map(t => [t.en.toLowerCase(), t]))
        learned = [...unique.values()].slice(-80)
      },
      onProgress: ({ done, total, translations, partial }) => {
        if (!current()) return
        this.progress = { ...log.job, done, total, partial }
        // Replacements are staged until every paragraph passes validation.
        if (!replacing && (done > 0 || partial)) {
          book.patch({ translations, ...(learned.length && { learnedTerms: learned }) })
        } else book.touch()
      },
    }).then(translations => {
      if (!current()) return
      const next = { ...doc, translations }
      if (learned.length) next.learnedTerms = learned
      next.translated = this.chapters(next).every(c => c.done === c.total)
      log.job.status = 'done'
      book.publish(next)
      this.progress = null
    }).catch(error => {
      if (!current()) return
      this.progress = { ...this.progress, status: 'error', error: !error.code && /[一-龥]/.test(error.message)
        ? error.message : '翻译中断，已保留完成的章节。' }
      if (replacing) this.progress.error = this.progress.error.split('。')[0] + '。旧译文已保留。'
      Object.assign(log.job, { status: 'error', error: this.progress.error })
      this.saveStatus()
    }).finally(() => { if (this.article === ctrl) this.article = null })
  }

  saveStatus() {
    try { this.book.commit() }
    catch {
      this.book.error = '翻译状态保存失败，请检查本地存储空间和权限。'
      this.book.touch()
    }
  }

  stopTranslation() {
    this.translating?.abort()
    this.translating = null
    if (this.article) {
      this.article.abort()
      this.article = null
      this.progress = { ...this.progress, status: 'paused' }
      const job = this.book.doc?.translationLog?.job
      if (job?.status === 'running') {
        job.status = 'paused'
        this.saveStatus()
      } else this.book.touch()
    }
  }

  stop() {
    this.exporting?.abort()
    for (const job of this.pending.values()) job.abort()
    this.pending.clear()
    this.stopTranslation()
    this.progress = null
    this.stats = null
    this.images.clear()
    this.termCache = null
  }

  async image(input) {
    const doc = this.check(input)
    if (!doc.paper.pdf) throw new Error('请重新导入原始 PDF。')
    try {
      const { image, width, height, anchors, words } = await this.draw(input)
      return { image, width, height, words, ...(anchors?.length && { anchors }) }
    } catch (error) {
      if (error.code === 'ENOENT') throw new Error('找不到本地 PDF，请重新导入同一文件。')
      throw error
    }
  }

  async draw(input) {
    const { page } = input
    const cached = this.images.get(page)
    if (cached) {
      this.images.delete(page)
      this.images.set(page, cached)
      return cached
    }
    if (this.pending.has(page)) return this.pending.get(page).promise
    const ctrl = new AbortController()
    this.pending.set(page, ctrl)
    // Serialize rasterization so fast wheel events cannot spawn a process per page.
    const previous = this.drawing
    ctrl.promise = (async () => {
      if (previous) await previous.catch(() => {})
      ctrl.signal.throwIfAborted()
      const bytes = await this.pdf(input)
      ctrl.signal.throwIfAborted()
      const result = await renderPdfPage(bytes, page, ctrl.signal, {
        hideAnnotations: this.book.doc.paper.source.startsWith('https://arxiv.org/abs/'),
        includeBlocks: !this.book.doc.layout?.geometry,
      })
      const doc = this.book.doc
      if (doc?.layout?.geometry) {
        const layout = doc.layout.pages.find(p => p.number === page)
        result.words = await pdfWords(bytes, page, ctrl.signal, result)
        if (layout) result.anchors = await linkBoxes(bytes, layout, this.book.links(doc).links, ctrl.signal, result.words)
      }
      ctrl.signal.throwIfAborted()
      this.images.set(page, result)
      let size = 0, count = 0
      for (const [i, entry] of [...this.images].reverse()) {
        size += entry.image.length
        if (++count > 6 || (i !== page && size > 14 * 1024 * 1024)) this.images.delete(i)
      }
      return result
    })()
    this.drawing = ctrl.promise
    try { return await ctrl.promise } finally {
      if (this.pending.get(page) === ctrl) this.pending.delete(page)
      if (this.drawing === ctrl.promise) this.drawing = null
    }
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
    if (doc.paper !== this.book.doc?.paper) throw new Error('论文已切换。')
    const layout = doc.layout?.pages.find(p => p.number === page)
    const rows = layout ? layout.rows.filter(r => r.text).map(r => asSource(r.text)) : passages(text, asset?.blocks)
    const cached = this.book.doc.translations?.[page]
    // Use the exact original preserved with each translation after a parser upgrade.
    if (cached && cached.every(Boolean) && (cached.length !== rows.length || cached.some((r, i) => r[r.source] !== rows[i].text))) {
      rows.splice(0, rows.length, ...cached.map(r => asSource(r[r.source])))
    }
    return { ...asset, issue, rows, translated: cached, language: sourceLanguage(text || rows.map(r => r.text).join(' ')) }
  }

  async translate(input) {
    const doc = this.check(input)
    const { page } = input
    if (doc.translations?.[page]) return doc.translations[page]
    if (doc.paper.pdf || this.article) throw new Error('请刷新伴读，使用新版全文翻译。')
    const { route } = this.book.models.take(input)
    if (this.translating?.page === page) return this.translating.promise
    this.translating?.abort()
    const ctrl = this.translating = new AbortController()
    ctrl.page = page
    ctrl.promise = (async () => {
      const { rows } = await this.page(input)
      ctrl.signal.throwIfAborted()
      if (!rows.length) throw new Error('本页没有可翻译的文字，请查看原版。')
      const data = await translatePage(this.book.ctx, this.book.sessionId, doc.paper, page, rows.map(r => r.text), ctrl.signal,
        () => {
          if (!this.book.models.check(route)) throw new Error('已停止翻译。')
          return this.book.models.start('translation', route)
        }, route)
      ctrl.signal.throwIfAborted()
      if (doc !== this.book.doc) throw new Error('已停止翻译。')
      this.book.patch({ translations: { ...doc.translations, [page]: data } })
      return data
    })()
    try { return await ctrl.promise } finally { if (ctrl === this.translating) this.translating = null }
  }

  async figures(input, sheets) {
    const doc = this.check({ paper: input.paper, page: 1 })
    if (!doc.paper.pdf || !doc.layout?.geometry) return {}
    if (this.exporting) throw new Error('正在生成图表，请稍候。')
    const ctrl = this.exporting = new AbortController()
    const images = {}
    try {
      const bytes = await this.pdf({ paper: input.paper, page: 1 })
      let size = 0
      for (const { number, rows, aspect } of doc.layout.pages) {
        if (sheets?.[number]) continue
        for (const [i, row] of rows.entries()) {
          if (!row.crop) continue
          ctrl.signal.throwIfAborted()
          const { image } = await renderPdfPage(bytes, number, ctrl.signal, {
            hideAnnotations: true, crop: row.crop, aspect,
          })
          size += image.length
          if (size > 48 * 1024 * 1024) throw new Error('图表总量超过 48 MiB，请取消附上全部图表，改为附上最近的原版页。')
          images[number + ':' + i] = image
        }
      }
      return images
    } finally { this.exporting = null }
  }

  exportImages() {
    return Object.fromEntries([...this.images].map(([page, { image }]) => [page, image]))
  }
}
