import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { renderHtml, renderMarkdown } from './export.js'
import { parsePaper, findArxiv } from './paper.js'
import { prepareArticle, LAYOUT_SCHEMA } from './article.js'
import { articleMath } from './math.js'
import { pdfLinks } from './pdf-links.js'
import { references } from './references.js'
import { Reading, hasPage } from './reading.js'
import { extractPaper, extractTurn, analyzePaper, analyzeTurn } from './analysis.js'

const digest = data => createHash('sha256').update(data).digest('hex')
const paperId = /^[a-f0-9]{24}$/
const noteKinds = new Set(['personal', 'idea', 'question', 'discussion'])
const ranks = [2, 4, 8, 16, 32, 64, 128]

function read(path) {
  try { return readFileSync(path, 'utf8') }
  catch (err) { if (err.code !== 'ENOENT') throw err }
}

function write(path, text) {
  const tmp = path + '.' + randomUUID() + '.tmp'
  try {
    writeFileSync(tmp, text, { flag: 'wx', mode: 0o600 })
    renameSync(tmp, path)
  } catch (error) {
    try { unlinkSync(tmp) } catch {}
    throw error
  }
}

function field(value, max) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error('请检查标题和正文长度。')
  return value.trim()
}

function snapshot(rank) {
  return ranks.includes(rank) ? { rank } : undefined
}

// A reference is written into the user's editable draft. Only accept it for the
// matching paper; typing in another session must never move its page pointer.
export function reference(question) {
  const tag = /\[(?:PaperAtlas|PaperLens):([a-f0-9]{24}):p(\d+)(?::r(\d+))?\]/.exec(question)
  return tag && { id: tag[1], page: Number(tag[2]), snapshot: snapshot(Number(tag[3])) }
}

export class Notebook {
  constructor(ctx, home, sessionId) {
    this.ctx = ctx
    this.sessionId = sessionId
    const sessionKey = digest(sessionId).slice(0, 24)
    this.dir = join(home, 'paper-atlas', sessionKey)
    // Reuse the entire old session in place, including any manually edited Markdown.
    // A new-format session always wins if both locations exist.
    let settings = read(join(this.dir, 'session.json'))
    if (settings === undefined) {
      const legacyDir = join(home, 'paperlens', sessionKey)
      settings = read(join(legacyDir, 'session.json'))
      if (settings !== undefined) this.dir = legacyDir
    }
    this.key = join(this.dir, 'session.json')
    this.version = randomUUID()
    this.tasks = new Set()
    this.pending = new Map()
    this.cancel = new AbortController()
    this.reading = new Reading(this)
    this.error = ''
    const saved = JSON.parse(settings ?? '{}')
    this.ai = saved.ai === true
    this.record = saved.record === true
    this.auto = saved.auto === true
    if (paperId.test(saved.paper)) this.doc = this.load(saved.paper)
  }

  load(id) {
    const raw = read(join(this.dir, id, 'state.json'))
    return raw ? JSON.parse(raw) : null
  }

  async prepare(doc, bytes, signal) {
    if (doc.layout?.schema !== LAYOUT_SCHEMA && doc.translations && Object.keys(doc.translations).length) {
      // Split and merged paragraphs cannot safely reuse every old pair.
      const backup = join(this.dir, doc.paper.id, doc.layout ? 'translations.v0.3.json' : 'translations.v0.2.json')
      if (read(backup) === undefined) write(backup, JSON.stringify(doc.translations))
    }
    await prepareArticle(doc, bytes, signal)
    if (doc.layout?.geometry && !doc.layout.pdfLinks && bytes) {
      doc.layout.pdfLinks = await pdfLinks(bytes, doc.layout.pages, signal)
    }
  }

  // Reuse the same targets for the sidebar and the PDF image hit regions.
  // Each translation checkpoint replaces the dictionary, leaving the source
  // and the stored PDF anchors intact.
  links(doc) {
    if (this.referenceCache?.layout !== doc.layout || this.referenceCache?.pairs !== doc.translations ||
        this.referenceCache?.pdfLinks !== doc.layout?.pdfLinks) {
      this.referenceCache = { layout: doc.layout, pairs: doc.translations,
        pdfLinks: doc.layout?.pdfLinks, value: references(doc) }
    }
    return this.referenceCache?.value
  }

  // Re-index older notebooks only when the reader actually opens. Header
  // polls must never start parsing or trigger a model call.
  async indexArticle() {
    const doc = this.doc
    if (!doc || this.migrationDeferred === doc) return
    const current = doc.layout?.schema === LAYOUT_SCHEMA
    if (current && (!doc.layout.geometry || doc.layout.pdfLinks)) return
    if (this.migration?.doc === doc) return this.migration.work
    const { signal } = this.cancel
    const work = (async () => {
      let bytes
      if (doc.paper.pdf) {
        try { bytes = await this.reading.pdf({ paper: doc.paper.id, page: 1 }) }
        catch { signal.throwIfAborted() }
      }
      await this.prepare(doc, bytes, signal)
      if (this.doc !== doc || signal.aborted) return
      if (doc.layout?.schema !== LAYOUT_SCHEMA || (current && !doc.layout.pdfLinks)) {
        this.migrationDeferred = doc
        return
      }
      if (!current && doc.guide.fallback) doc.guide = extractPaper(doc.paper)
      this.commit()
    })()
    this.migration = { doc, work }
    try { await work } finally { if (this.migration?.doc === doc) this.migration = null }
  }

  configure() {
    mkdirSync(this.dir, { recursive: true, mode: 0o700 })
    write(this.key, JSON.stringify({ ai: this.ai, record: this.record, auto: this.auto, paper: this.doc?.paper.id }))
    this.touch()
  }

  touch() { this.version = randomUUID() }

  commit() {
    const doc = this.doc
    doc.updatedAt = Date.now()
    const dir = join(this.dir, doc.paper.id)
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    const md = renderMarkdown(doc)
    const old = read(join(dir, 'notes.md'))
    // Preserve edits made outside the sidebar. Never overwrite a manually changed notes.md.
    doc.externalEdit = old !== undefined && digest(old) !== doc.mdHash
    if (!doc.externalEdit) doc.mdHash = digest(md)
    write(join(dir, 'state.json'), JSON.stringify(doc))
    write(join(dir, doc.externalEdit ? 'notes.generated.md' : 'notes.md'), md)
    write(join(dir, 'notes.html'), renderHtml(doc))
    this.touch()
  }

  view(since, summary = false) {
    const status = {
      version: this.version, candidate: this.candidate ?? null, autoOpened: this.autoOpened,
      ai: this.ai, record: this.record, auto: this.auto,
      active: Boolean(this.doc), importing: !!this.importing, busy: this.tasks.size,
      error: this.error, session: this.sessionId, translation: this.reading.progress || null,
    }
    if (!summary && since !== this.version) {
      status.doc = this.doc ?? null
      status.math = articleMath(this.doc)
      status.references = this.doc?.layout ? this.links(this.doc) : null
    }
    return status
  }

  stopNotes() {
    this.cancel.abort()
    this.tasks.clear()
    this.pending.clear()
  }

  dispose() {
    this.reading.stop()
    this.stopNotes()
  }

  schedule(key, run, apply) {
    if (this.tasks.has(key)) return
    const { signal } = this.cancel
    this.tasks.add(key)
    this.touch()
    // Sequence requests for a session to avoid competing with a burst of chat turns.
    this.chain = (this.chain ?? Promise.resolve()).then(async () => {
      if (signal.aborted) return
      try {
        const value = await run(signal)
        if (!signal.aborted && apply(value)) this.commit()
      } catch {
        if (!signal.aborted) this.error = '整理未完成，已保留原文或问答摘录。'
      } finally {
        if (!signal.aborted) {
          this.tasks.delete(key)
          this.touch()
        }
      }
    })
  }

  guide() {
    const { paper } = this.doc
    this.error = ''
    this.schedule('guide', signal => analyzePaper(this.ctx, this.sessionId, paper, signal), guide => {
      if (guide.fallback && !this.doc.guide.fallback) {
        this.error = guide.reason + '，已保留上一次导读。'
        return false
      }
      this.doc.guide = guide
      return true
    })
  }

  async open(input, automatic = false) {
    if (this.importing) throw new Error('论文正在导入，请稍候。')
    const { signal } = this.cancel
    this.importing = true
    this.autoId = automatic ? input.data : null
    this.error = ''
    this.touch()
    try {
      let pdf
      const paper = await parsePaper(input, { signal, onPdf: bytes => { pdf = bytes } })
      signal.throwIfAborted()
      let doc = this.load(paper.id) || { paper, notes: [] }
      if (pdf && !doc.paper.pdf) delete doc.layout
      if (!doc.layout?.geometry && pdf) doc.paper = paper
      await this.prepare(doc, pdf, signal)
      signal.throwIfAborted()
      // Keep notes written in another tab while the PDF was being indexed.
      const latest = this.load(paper.id)
      if (latest) {
        if (latest.layout?.schema === LAYOUT_SCHEMA && latest.layout.geometry && latest.paper.pdf) {
          latest.layout.pdfLinks ??= doc.layout?.pdfLinks
          doc = latest
        }
        else Object.assign(doc, { notes: latest.notes, guide: latest.guide, mdHash: latest.mdHash })
      }
      if (!doc.guide || doc.guide.fallback) doc.guide = extractPaper(doc.paper)
      if (pdf) {
        const dir = join(this.dir, paper.id)
        mkdirSync(dir, { recursive: true, mode: 0o700 })
        write(join(dir, 'source.pdf'), pdf)
      }
      const waiting = this.pending.get(this.autoId)
      this.dispose()
      this.cancel = new AbortController()
      this.chain = null
      this.doc = doc
      this.ai = input.ai === true
      this.record = input.record !== false
      this.auto = input.auto === true
      this.autoOpened = this.autoId
      this.candidate = null
      this.commit()
      this.configure()
      if (this.ai && doc.guide.fallback && doc.paper.pages.some(p => p.text)) this.guide()
      return waiting
    } finally {
      this.importing = false
      this.autoId = null
      this.touch()
    }
  }

  // For an unbound chat only keep the explicit identifier in memory. No PDF
  // download, model request, or transcript persistence before activation.
  suggest(text) {
    if (reference(text)) return
    const id = findArxiv(text)
    if (!id || findArxiv(this.doc?.paper.source) === id) return
    this.candidate = id
    this.touch()
    if (!this.auto || this.importing || !this.record) return
    this.open({ kind: 'arxiv', data: id, ai: this.ai, record: true, auto: true }, true)
      .then(turns => {
        if (turns) for (const turn of turns) this.capture(turn)
      })
      .catch(err => { if (err.name !== 'AbortError') { this.error = err.message; this.touch() } })
      .finally(() => this.pending.delete(id))
  }

  // Bind the question when it arrives, so changing papers while the model
  // answers cannot route that reply to a different paper.
  destination() {
    if (!this.record) return null
    if (this.importing) return this.autoId
    return this.doc && (findArxiv(this.doc.paper.source) || this.doc.paper.id)
  }

  capture(turn, target = this.destination()) {
    if (!this.record || !target || target !== this.destination()) return
    const ref = reference(turn.question)
    const arxiv = ref ? null : findArxiv(turn.question)
    if (this.importing) {
      if (this.autoId && this.auto && (!arxiv || arxiv === this.autoId)) {
        const queue = this.pending.get(this.autoId) ?? []
        if (!queue.some(t => t.seq === turn.seq)) queue.push(turn)
        this.pending.set(this.autoId, queue)
      }
      return
    }
    if (!this.doc || (arxiv && arxiv !== findArxiv(this.doc.paper.source))) return
    const { paper, notes } = this.doc
    if (ref && ref.id !== paper.id) return
    const page = hasPage(paper, ref?.page) ? ref.page : undefined
    if (notes.some(n => n.seq === turn.seq)) return
    const input = { ...turn, page }
    const note = {
      ...extractTurn(paper, input), page: page ?? null, id: randomUUID(), seq: turn.seq, turn: turn.turn,
      question: turn.question, answer: turn.answer, createdAt: turn.createdAt, snapshot: ref?.snapshot,
    }
    notes.push(note)
    this.commit()
    if (this.ai) this.refine(note)
  }

  refine(note) {
    const { paper } = this.doc
    this.schedule(note.id, signal => analyzeTurn(this.ctx, this.sessionId, paper, note, signal), result => {
      const i = this.doc.notes.indexOf(note)
      if (i < 0 || note.edited) return false
      this.doc.notes[i] = { ...note, fallback: false, reason: undefined, ...result, page: result.page ?? note.page }
      return true
    })
  }

  update(input) {
    if (input.action === 'settings') {
      for (const prop of ['record', 'ai', 'auto']) if (typeof input[prop] === 'boolean') this[prop] = input[prop]
      if (!this.ai || !this.record || this.importing) {
        this.stopNotes()
        if (!this.ai) this.reading.stopTranslation()
        this.cancel = new AbortController()
        this.chain = null
      }
      this.configure()
      return
    }
    const doc = this.doc
    if (!doc || input.paper !== doc.paper.id) throw new Error('当前论文已切换，请刷新侧栏。')
    if (input.action === 'analyze') {
      if (!this.ai) throw new Error('请先启用会话模型。')
      this.guide()
      return
    }
    const index = doc.notes.findIndex(n => n.id === input.id)
    const previous = doc.notes[index]
    if (input.id && !previous) throw new Error('笔记已变化，请重新打开。')
    if (input.action === 'retry' && previous?.question && !previous.edited && this.ai) {
      this.refine(previous)
      return
    }
    if (input.action === 'remove' && previous) {
      doc.notes.splice(index, 1)
    } else if (input.action === 'save') {
      const entry = {
        ...previous, title: field(input.title, 160), body: field(input.body, 8000),
        kind: noteKinds.has(input.kind) ? input.kind : 'personal', edited: true,
        id: previous?.id ?? randomUUID(), createdAt: previous?.createdAt ?? Date.now(),
        page: previous?.page ?? (hasPage(doc.paper, input.page) ? input.page : null),
        snapshot: previous?.snapshot ?? snapshot(input.rank),
      }
      if (previous) doc.notes[index] = entry
      else doc.notes.push(entry)
    } else throw new Error('无效操作。')
    this.commit()
  }
}
