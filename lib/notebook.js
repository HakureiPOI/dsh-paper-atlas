import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { renderHtml, renderMarkdown } from './export.js'
import { parsePaper, findArxiv } from './paper.js'
import { prepareArticle, LAYOUT_SCHEMA } from './article.js'
import { sourceId, readStructure, applyStructure } from './structure/index.js'
import { articleMath } from './math.js'
import { changeAnnotations } from './annotations.js'
import { editTerm } from './glossary.js'
import { pdfLinks } from './pdf-links.js'
import { references } from './references.js'
import { ModelTasks } from './model-tasks.js'
import { Reading, hasPage } from './reading.js'
import { extractPaper, extractTurn, analyzePaper, analyzeTurn } from './analysis.js'

const digest = data => createHash('sha256').update(data).digest('hex')
const paperId = /^[a-f0-9]{24}$/
const noteKinds = new Set(['personal', 'idea', 'question', 'discussion'])
const ranks = [2, 4, 8, 16, 32, 64, 128]
const exportError = '本地记录已保存，笔记文件更新失败，请检查存储目录。'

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

// Only keep a location verified against this paper. Derive page offsets
// and coordinates from the host's own rows, never from the editable body.
function excerptAnchor(doc, page, anchor) {
  const rows = doc.layout?.pages.find(p => p.number === page)?.rows
  if (!rows || !Number.isInteger(anchor?.i)) return
  const { i, quote, start } = anchor
  const row = rows[i]
  if (!row) return
  if (!quote && row.crop) return { i, crop: row.crop }
  const structure = anchor.structure === true
  const source = r => (structure ? r.structured?.text : r.text) || ''
  if (typeof quote !== 'string' || !quote.trim() || quote.length > 2500 ||
      !Number.isInteger(start) || start < 0 || source(row).slice(start, start + quote.length) !== quote) return
  const length = s => s.replace(/[\s\u00ad]/g, '').length
  let offset = length(source(row).slice(0, start))
  for (let j = 0; j < i; j++) offset += length(source(rows[j]))
  return { i, structure, quote, offset }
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
    this.tasks = new Map()
    this.models = new ModelTasks(this)
    this.pending = new Map()
    this.recording = Symbol()
    this.cancel = new AbortController()
    this.reading = new Reading(this)
    this.error = ''
    const saved = JSON.parse(settings ?? '{}')
    // Never migrate legacy AI opt-ins to permission for future calls.
    this.scope = ['off', 'paper', 'all'].includes(saved.scope) ? saved.scope : saved.record ? 'paper' : 'off'
    this.auto = saved.auto === true
    this.smart = saved.smart !== false
    if (paperId.test(saved.paper)) this.doc = this.load(saved.paper)
    this.loadUsage()
  }

  get record() { return this.scope !== 'off' }

  loadUsage() {
    this.usage = {}
    if (!this.doc) return
    this.usageFile = join(this.dir, this.doc.paper.id, 'usage.json')
    try { this.usage = JSON.parse(read(this.usageFile) ?? '{}') }
    catch { this.error = '历史调用记录无法读取。' }
  }

  saveUsage() {
    try { write(this.usageFile, JSON.stringify(this.usage)) }
    catch { this.error = '调用记录保存失败，请检查存储目录。' }
    this.touch()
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
      // Parsing may replace the layout, rewrite paper metadata and align
      // translations. Leave the old schema live until the upgrade is durable.
      const staged = { ...doc, paper: { ...doc.paper }, layout: doc.layout && { ...doc.layout } }
      await this.prepare(staged, bytes, signal)
      if (this.doc !== doc || signal.aborted) return
      if (staged.layout?.schema !== LAYOUT_SCHEMA || (current && !staged.layout.pdfLinks)) {
        this.migrationDeferred = doc
        return
      }
      // A note or annotation may have arrived during parsing.
      const next = { ...doc, paper: staged.paper, layout: staged.layout }
      if (!current) {
        if (staged.translations) next.translations = staged.translations
        if (!staged.translated) delete next.translated
        if (!next.guide || next.guide.fallback) next.guide = extractPaper(next.paper, undefined, { layout: next.layout })
      }
      this.publish(next)
    })()
    this.migration = { doc, work }
    try { await work } finally { if (this.migration?.doc === doc) this.migration = null }
  }

  configure(settings, doc = this.doc) {
    mkdirSync(this.dir, { recursive: true, mode: 0o700 })
    write(this.key, JSON.stringify({ ...settings, record: settings.scope !== 'off', paper: doc?.paper.id }))
    Object.assign(this, settings)
    this.touch()
  }

  touch() { this.version = randomUUID() }

  commit(doc = this.doc, { settings, merge } = {}) {
    const dir = join(this.dir, doc.paper.id)
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    const md = renderMarkdown(doc)
    const old = read(join(dir, 'notes.md'))
    // Preserve edits made outside the sidebar. Never overwrite a manually changed notes.md.
    const previousHash = doc.mdHash
    const externalEdit = old !== undefined && digest(old) !== previousHash
    const metadata = { updatedAt: Date.now(), externalEdit, mdHash: externalEdit ? previousHash : digest(md) }
    const state = join(dir, 'state.json')
    write(state, JSON.stringify({ ...doc, ...metadata }))
    // Only point the session at an already durable paper. Neither the active
    // document nor its recording permissions change on a failed switch.
    if (settings) this.configure(settings, doc)
    Object.assign(doc, metadata)
    if (merge) Object.assign(this.doc, doc)
    else this.doc = doc
    this.touch()
    if (this.error === exportError) this.error = ''
    try { write(join(dir, externalEdit ? 'notes.generated.md' : 'notes.md'), md) }
    catch {
      this.error = exportError
      if (!externalEdit && previousHash !== metadata.mdHash) {
        // The old Markdown is still ours. Keep its fingerprint so the next
        // save can refresh it, even after a restart. If this also fails, the
        // conservative fallback treats the old file as externally edited.
        this.doc.mdHash = previousHash
        try { write(state, JSON.stringify(this.doc)) } catch {}
      }
    }
    try { write(join(dir, 'notes.html'), renderHtml(this.doc)) }
    catch { this.error = exportError }
  }

  publish(next, options) {
    try { this.commit(next, options) }
    catch { throw new Error('保存失败，请检查本地存储空间和权限。') }
  }

  // Keep the active document identity for concurrent translation, layout
  // and note jobs, but expose the changed fields only after a successful save.
  patch(fields) {
    this.publish({ ...this.doc, ...fields }, { merge: true })
  }

  view(since, summary = false) {
    const status = {
      version: this.version, candidate: this.candidate ?? null, autoOpened: this.autoOpened,
      scope: this.scope, record: this.record, auto: this.auto, smart: this.smart,
      noteAI: !!this.models.automatic, allowance: this.models.automatic?.remaining || 0,
      noteModel: this.models.automatic?.route.model, guiding: this.tasks.has('guide'),
      active: Boolean(this.doc), importing: !!this.importing, busy: this.tasks.size,
      error: this.error, session: this.sessionId, translation: this.reading.progress || null,
    }
    if (!summary && since !== this.version) {
      status.usage = this.usage
      status.doc = this.doc ?? null
      if (this.doc?.layoutHistory) {
        status.doc = { ...this.doc }
        delete status.doc.layoutHistory
      }
      status.math = articleMath(this.doc)
      status.chapters = this.doc?.layout ? this.reading.chapters(this.doc) : []
      status.references = this.doc?.layout ? this.links(this.doc) : null
      status.glossary = this.doc?.layout ? this.reading.glossary(this.doc) : null
    }
    return status
  }

  stopTask(key) {
    const cancel = this.tasks.get(key)
    if (!cancel) return
    this.tasks.delete(key)
    cancel()
    if (!this.tasks.size) this.chain = null
    this.touch()
  }

  stopTasks(kind = 'all') {
    for (const key of this.tasks.keys()) {
      if (kind !== 'all' && (key === 'guide') !== (kind === 'guide')) continue
      this.stopTask(key)
    }
    if (kind !== 'guide') this.models.clear()
    if (kind === 'all') this.reading.stopTranslation()
    this.touch()
  }

  dispose() {
    this.cancel.abort()
    this.pending.clear()
    this.stopTasks()
    this.reading.stop()
  }

  schedule(key, route, run, apply, { note, grant } = {}) {
    if (this.tasks.has(key)) return
    const settle = grant && this.models.reserveNote(grant)
    if (grant && !settle) return
    const ctrl = new AbortController()
    const { signal } = ctrl
    const valid = () => (!grant || grant === this.models.automatic) &&
      (!note || (!note.edited && this.doc.notes.includes(note))) && this.models.check(route)
    this.tasks.set(key, () => {
      settle?.(false)
      ctrl.abort()
    })
    this.touch()
    // Sequence requests for a session to avoid competing with a burst of chat turns.
    this.chain = (this.chain ?? Promise.resolve()).then(async () => {
      if (signal.aborted) return
      try {
        if (!valid()) return
        const value = await run(signal, { route, layout: this.doc.layout, onStream: () => {
          // Model preparation is asynchronous. Recheck at the last point
          // before the question and answer can leave the host.
          signal.throwIfAborted()
          if (!valid()) {
            this.stopTask(key)
            signal.throwIfAborted()
          }
          settle?.(true)
          return this.models.start(key === 'guide' ? 'guide' : 'notes', route)
        } })
        if (!signal.aborted) {
          const fields = apply(value)
          if (fields) this.patch(fields)
        }
      } catch {
        if (!signal.aborted) this.error = '整理未完成，已保留原文或问答摘录。'
      } finally {
        if (!signal.aborted) {
          settle?.(false)
          this.tasks.delete(key)
          this.touch()
        }
      }
    })
  }

  guide(route, previous) {
    const { paper } = this.doc
    this.error = ''
    this.schedule('guide', route, (signal, options) => analyzePaper(this.ctx, this.sessionId, paper, signal, { ...options, previous }), guide => {
      if (guide.fallback && !this.doc.guide.fallback) {
        this.error = guide.reason + '，已保留上一次导读。'
        return false
      }
      return { guide }
    })
  }

  async open(input, automatic = false) {
    if (this.importing) throw new Error('论文正在导入，请稍候。')
    const { signal } = this.cancel
    this.importing = true
    this.autoId = automatic ? input.data : null
    // Automatic imports can receive the initiating turn while loading.
    if (automatic) this.recording = Symbol()
    this.error = ''
    this.touch()
    try {
      let pdf
      const paper = await parsePaper(input, { signal, onPdf: bytes => { pdf = bytes } })
      signal.throwIfAborted()
      const smart = typeof input.smart === 'boolean' ? input.smart : this.smart
      const id = pdf && sourceId(paper)
      const rawPages = paper.pages
      let doc = this.load(paper.id) || { paper, notes: [] }
      if (pdf && !doc.paper.pdf) delete doc.layout
      if (!doc.layout?.geometry && pdf) doc.paper = paper
      await this.prepare(doc, pdf, signal)
      const structure = pdf && await readStructure(doc, { ...input, smart }, id, signal, rawPages)
      signal.throwIfAborted()
      // Keep notes written in another tab while the PDF was being indexed.
      const latest = this.load(paper.id)
      if (latest) {
        if (latest.layout?.schema === LAYOUT_SCHEMA && (!pdf || latest.layout.geometry && latest.paper.pdf)) {
          latest.layout.pdfLinks ??= doc.layout?.pdfLinks
          doc = latest
        }
        else Object.assign(doc, { notes: latest.notes, annotations: latest.annotations, terms: latest.terms,
          learnedTerms: latest.learnedTerms, guide: latest.guide, mdHash: latest.mdHash })
      }
      if (pdf) {
        doc.paper.source = paper.source
        applyStructure(doc, structure)
      }
      if (!doc.guide || doc.guide.fallback) doc.guide = extractPaper(doc.paper, undefined, { layout: doc.layout })
      if (pdf) {
        const dir = join(this.dir, paper.id)
        mkdirSync(dir, { recursive: true, mode: 0o700 })
        write(join(dir, 'source.pdf'), pdf)
      }
      const waiting = this.pending.get(this.autoId)
      this.dispose()
      if (!automatic) this.recording = Symbol()
      // Disposing the active job records the interrupted call after the
      // original state was read. Keep it when reopening this very paper.
      if (this.doc?.paper.id === paper.id && this.doc.translationLog) doc.translationLog = this.doc.translationLog
      this.cancel = new AbortController()
      this.chain = null
      const scope = ['off', 'paper', 'all'].includes(input.scope) ? input.scope :
        input.record === true ? 'all' : input.record === false ? 'off' : 'paper'
      this.publish(doc, { settings: { scope, auto: input.auto === true, smart } })
      this.loadUsage()
      this.autoOpened = this.autoId
      this.candidate = null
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
    this.open({ kind: 'arxiv', data: id, scope: this.scope, auto: true }, true)
      .then(turns => {
        if (turns) for (const { turn, target } of turns) this.capture(turn, target)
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

  // A later scope expansion or grant cannot include an earlier question.
  // Check the scope again on completion in case it has been narrowed.
  captureTarget(question) {
    const destination = this.destination()
    if (!destination || (this.scope === 'paper' && !reference(question))) return null
    const grant = !this.importing && this.models.automatic?.remaining ? this.models.automatic : null
    return { destination, recording: this.recording, grant }
  }

  capture(turn, target = this.captureTarget(turn.question)) {
    if (!target || target.recording !== this.recording || target.destination !== this.destination()) return
    const ref = reference(turn.question)
    if (this.scope === 'paper' && !ref) return
    const arxiv = ref ? null : findArxiv(turn.question)
    if (this.importing) {
      if (this.autoId && this.auto && (!arxiv || arxiv === this.autoId)) {
        const queue = this.pending.get(this.autoId) ?? []
        if (!queue.some(t => t.turn.seq === turn.seq)) queue.push({ turn, target })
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
    this.patch({ notes: [...notes, note] })
    if (target.grant) this.refine(note, target.grant.route, target.grant)
  }

  refine(note, route, grant) {
    const { paper } = this.doc
    this.schedule(note.id, route, (signal, options) => analyzeTurn(this.ctx, this.sessionId, paper, note, signal, options), result => {
      const i = this.doc.notes.indexOf(note)
      if (i < 0 || note.edited) return false
      if (result.fallback && !note.fallback) {
        this.error = result.reason + '，已保留上一次笔记。'
        return false
      }
      const entry = { ...note, fallback: false, reason: undefined, ...result, page: result.page ?? note.page }
      return { notes: this.doc.notes.with(i, entry) }
    }, { note, grant })
  }

  async annotate(input) {
    let doc = this.reading.check(input)
    let words
    if (input.id === undefined && input.source === 'pdf') {
      if (!doc.paper.pdf || !doc.layout?.geometry) throw new Error('当前论文没有可用的原版坐标。')
      words = (await this.reading.draw(input)).words
      // Translation can publish a new record while the same PDF is rendering.
      if (doc.layout !== this.doc?.layout) throw new Error('论文或版面已切换，请重新选择。')
      doc = this.doc
    }
    this.patch({ annotations: changeAnnotations(doc, input, words) })
  }

  update(input) {
    if (input.action === 'settings') {
      const scope = input.scope ?? (input.record === false ? 'off' : input.record === true ? 'all' : this.scope)
      if (!['off', 'paper', 'all'].includes(scope)) throw Error('请选择记录范围。')
      if (input.ai === true) throw Error('请刷新伴读，分别授权导读、翻译和笔记。')
      if (scope !== this.scope) this.stopTasks('notes')
      if (scope === 'off') this.recording = Symbol()
      const auto = typeof input.auto === 'boolean' ? input.auto : this.auto
      const smart = typeof input.smart === 'boolean' ? input.smart : this.smart
      if (input.ai === false) this.stopTasks()
      if (this.importing) {
        this.cancel.abort()
        this.pending.clear()
        this.cancel = new AbortController()
      }
      try { this.configure({ scope, auto, smart }) }
      catch {
        // A storage error may not broaden consent or defeat an opt-out.
        if (scope === 'off' || this.scope === 'all') this.scope = scope
        if (!auto) this.auto = false
        if (!smart) this.smart = false
        this.touch()
        throw new Error('设置保存失败，请检查存储目录并在重启前重新保存。')
      }
      return
    }
    const doc = this.doc
    if (!doc || input.paper !== doc.paper.id) throw new Error('当前论文已切换，请刷新侧栏。')
    if (input.action === 'save-term' || input.action === 'remove-term') {
      if (this.reading.article || this.reading.translating) throw new Error('请先暂停翻译，再编辑术语。')
      const next = { ...doc }
      editTerm(next, input)
      this.publish(next)
      return
    }
    if (input.action === 'stop-models') return this.stopTasks()
    if (input.action === 'stop-notes') return this.stopTasks('notes')
    if (input.action === 'stop-guide') return this.stopTasks('guide')
    if (input.action === 'enable-notes') {
      this.models.take(input)
      this.error = ''
      this.touch()
      return
    }
    if (input.action === 'analyze' || input.action === 'supplement') {
      if (this.tasks.has('guide')) throw new Error('正在生成导读，请稍候。')
      this.guide(this.models.take(input).route, input.action === 'supplement' ? doc.guide : undefined)
      return
    }
    const index = doc.notes.findIndex(n => n.id === input.id)
    const previous = doc.notes[index]
    if (input.id && !previous) throw new Error('笔记已变化，请重新打开。')
    if (input.action === 'retry' && previous?.question && !previous.edited) {
      this.refine(previous, this.models.take(input).route)
      return
    }
    const notes = [...doc.notes]
    if (input.action === 'remove' && previous) {
      notes.splice(index, 1)
    } else if (input.action === 'save') {
      const entry = {
        ...previous, title: field(input.title, 160), body: field(input.body, 8000),
        kind: noteKinds.has(input.kind) ? input.kind : 'personal', edited: true,
        id: previous?.id ?? randomUUID(), createdAt: previous?.createdAt ?? Date.now(),
        page: previous?.page ?? (hasPage(doc.paper, input.page) ? input.page : null),
        snapshot: previous?.snapshot ?? snapshot(input.rank),
      }
      if (!previous && input.anchor) entry.anchor = excerptAnchor(doc, entry.page, input.anchor)
      // Never reclassify edited discussion entries or prefilled excerpts as
      // hand-written. Legacy notes without known provenance stay unclassified.
      if (!previous && input.origin === 'manual' && input.page == null && !input.rank) entry.origin = 'manual'
      if (previous) notes[index] = entry
      else notes.push(entry)
    } else throw new Error('无效操作。')
    // Editing or deleting withdraws permission even if the disk write fails.
    if (previous) this.stopTask(previous.id)
    this.patch({ notes })
  }
}
