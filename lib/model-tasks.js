import { randomUUID } from 'node:crypto'
import { modelRoute, planTranslation } from './translation.js'
import { recordCall } from './translation-center.js'

const sameModel = (a, b) => a.provider === b.provider && a.model === b.model
const key = ({ action, paper, chapter, replace, refreshTerms, page, id }) =>
  JSON.stringify([action, paper, chapter, replace === true, refreshTerms === true, page, id])
const tasks = new Set(['translate-article', 'translate', 'analyze', 'supplement', 'retry', 'enable-notes'])
const stale = '任务、论文或会话模型已变化，请重新确认。'

// Preview and execute are separate operations. Grants live only in this DSH
// session and cannot authorize another chapter, model, note or replacement.
export class ModelTasks {
  constructor(book) {
    this.book = book
    this.plans = new Map()
    this.planning = new AbortController()
  }

  clear() {
    this.planning.abort()
    this.planning = new AbortController()
    this.plans.clear()
    this.automatic = null
  }

  async plan(input) {
    const { doc, ctx, sessionId, scope, cancel } = this.book
    const signal = AbortSignal.any([this.planning.signal, cancel.signal])
    const { task, paper, id, chapter, replace, refreshTerms } = input
    if (!doc || paper !== doc.paper.id || !tasks.has(task)) throw Error(stale)
    if (task === 'translate-article') this.book.reading.checkArticle(doc, input)
    if (task === 'enable-notes' && scope === 'off') throw Error('请先选择问答记录范围。')
    if (task === 'supplement' && (!doc.guide?.repair?.length || doc.guide.fallback)) throw Error('当前导读没有待补内容。')
    const note = task === 'retry' && doc.notes.find(n => n.id === id && n.question && !n.edited)
    if (task === 'retry' && !note) throw Error('这条笔记已变化，请重新查看。')
    const route = modelRoute(ctx, sessionId, task === 'translate' ? 4800 : 16384)
    const references = { guide: task === 'supplement' && doc.guide, layout: doc.layout, translations: doc.translations, terms: doc.terms }
    const translation = task === 'translate-article' &&
      await planTranslation(ctx, sessionId, doc, { chapter, replace, refreshTerms }, signal)
    signal.throwIfAborted()
    if (doc !== this.book.doc || this.book.scope !== scope ||
      translation && !sameModel(translation.profile.route, route)) throw Error(stale)
    const consent = randomUUID()
    if (this.plans.size >= 8) this.plans.delete(this.plans.keys().next().value)
    this.plans.set(consent, { ...references, note, route, scope, profile: translation?.profile,
      key: key({ ...input, action: task }), expires: Date.now() + 300000 })
    const { provider, model } = route
    return { consent, provider, model, scope, title: doc.paper.title,
      ...(translation && { batches: translation.batches, paragraphs: translation.paragraphs,
        characters: translation.characters,
        section: chapter && this.book.reading.chapters(doc).find(c => c.id === chapter)?.title }) }
  }

  take(input) {
    const { doc, ctx, sessionId, scope } = this.book
    const plan = this.plans.get(input.consent)
    this.plans.delete(input.consent)
    if (!plan) throw Error('请先确认本次模型调用和费用范围。')
    if (plan.key !== key(input) || Date.now() >= plan.expires || plan.scope !== scope ||
      !doc || doc.layout !== plan.layout || !sameModel(plan.route, modelRoute(ctx, sessionId)) ||
      (plan.profile && (doc.translations !== plan.translations || doc.terms !== plan.terms)) ||
      (plan.guide && doc.guide !== plan.guide) || (plan.note && !doc.notes.includes(plan.note))) throw Error(stale)
    const maxRepairs = input.maxRepairs ?? 0
    if (![0, 1, 2, 4].includes(maxRepairs)) throw Error('请选择补译次数。')
    if (input.action === 'enable-notes') {
      if (![1, 5, 10, 20].includes(input.limit)) throw Error('请选择自动整理次数。')
      this.automatic = { route: plan.route, remaining: input.limit, reserved: 0 }
    }
    return { route: plan.route, profile: plan.profile, maxRepairs }
  }

  // Reserve one of the next N turns when enqueuing, but charge it only
  // when sending. A cancelled reservation cannot replenish a newer grant.
  reserveNote(grant) {
    if (grant !== this.automatic || !grant.remaining || !this.check(grant.route)) return
    grant.remaining--
    grant.reserved++
    let pending = true
    return sent => {
      if (!pending) return
      pending = false
      grant.reserved--
      if (!sent) grant.remaining++
      if (grant === this.automatic && !grant.remaining && !grant.reserved) this.automatic = null
    }
  }

  check(route) {
    let current
    try { current = modelRoute(this.book.ctx, this.book.sessionId) }
    catch { /* A disconnected or removed model also ends consent. */ }
    // A pending batch for an older model may finish preparing after the
    // user has already authorized notes on the new model.
    if (this.automatic && (!current || !sameModel(this.automatic.route, current))) this.automatic = null
    if (current && sameModel(route, current)) return true
    this.book.error = '会话模型已变化，已停止本次请求。请核对模型后重新授权。'
    this.book.touch()
    return false
  }

  // Persist only counts and token snapshots, never a prompt, answer or key.
  start(kind, route) {
    const book = this.book
    const usage = book.usage
    const log = usage[kind] ??= { calls: 0, repairs: 0, reported: 0, input: 0, output: 0, recent: [] }
    const report = recordCall(log, { at: Date.now(), provider: route.provider, model: route.model })
    book.saveUsage()
    return value => {
      if (book.usage !== usage) return
      report(value)
      book.saveUsage()
    }
  }
}
