import { homedir } from 'node:os'
import { join } from 'node:path'
import { editLayout } from './lib/layout-editor.js'
import { Notebook } from './lib/notebook.js'
import { renderMarkdown, renderHtml } from './lib/export.js'
import { observeTurns } from './lib/turns.js'

export const name = 'dsh-paper-atlas'
export const inject = ['sessions', 'webServer', 'agents', 'llm']

// Allow a 20 MiB PDF and a 2 MiB companion in one base64-encoded JSON body.
const limit = 30 * 1024 * 1024
const uploadError = '文件过大。PDF 最大 20 MiB，补充源文件最大 2 MiB。'
async function body(req) {
  const chunks = []
  let bytes = 0
  for await (const chunk of req) {
    bytes += chunk.length
    if (bytes > limit) throw new Error(uploadError)
    chunks.push(chunk)
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) }
  catch { throw new Error('无法读取请求。') }
}

export function apply(ctx) {
  const home = process.env.DSH_HOME || join(homedir(), '.dsh')
  const books = new Map()
  // Session IDs survive reopening. Late events from the old instance must
  // never acquire the new instance's recording target or model allowance.
  const disposed = new WeakSet()
  const get = id => {
    if (!books.has(id)) books.set(id, new Notebook(ctx, home, id))
    return books.get(id)
  }
  const observe = observeTurns((id, question) => {
    const book = get(id)
    book.suggest(question)
    return book.captureTarget(question)
  }, (id, turn, target) => books.get(id)?.capture(turn, target))
  ctx.on('session/event', (session, event) => {
    if (disposed.has(session)) return
    try { observe(session, event) }
    catch {
      const book = books.get(session.id)
      if (book) { book.error = '本地记录失败，请检查存储目录。'; book.touch() }
    }
  }, { global: true })
  ctx.on('session/disposed', session => {
    if (disposed.has(session)) return
    disposed.add(session)
    books.get(session.id)?.dispose()
    books.delete(session.id)
  }, { global: true })
  ctx.effect(() => () => {
    for (const book of books.values()) book.dispose()
    books.clear()
  }, 'paper-atlas: stop background jobs')

  async function handler(req, res, peer) {
    const send = (code, value) => {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(value))
    }
    if (peer?.principal?.kind !== 'owner') return send(403, { error: '仅限本机工作区所有者使用。' })
    if (req.method !== 'POST') return send(405, { error: '请使用 POST。' })
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') return send(415, { error: '需要 JSON。' })
    if (Number(req.headers['content-length']) > limit) return send(413, { error: uploadError })
    try {
      const input = await body(req)
      const id = input?.session
      if (typeof id !== 'string' || !id || id.length > 256 || !ctx.sessions.get(id)) {
        return send(404, { error: '请先打开一个 DSH 会话。' })
      }
      const book = get(id)
      if (input.action === 'state' && !input.summary) await book.indexArticle()
      else if (input.action === 'model-plan') return send(200, await book.models.plan(input))
      else if (input.action === 'annotate') await book.annotate(input)
      else if (input.action === 'open') await book.open(input)
      else if (input.action === 'layout-preview') return send(200, await editLayout(book, input))
      else if (input.action === 'layout-edit') await editLayout(book, input)
      else if (input.action === 'translate-article') {
        await book.indexArticle()
        book.reading.startArticle(input)
      } else if (input.action === 'pause-translation') {
        book.reading.check({ paper: input.paper, page: book.doc?.layout?.pages[0]?.number })
        book.reading.stopTranslation()
      } else if (input.action === 'page') return send(200, await book.reading.page(input))
      else if (input.action === 'image') return send(200, await book.reading.image(input))
      else if (input.action === 'translate') return send(200, { translated: await book.reading.translate(input) })
      else if (input.action === 'pdf') {
        const bytes = await book.reading.pdf(input)
        res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="paper.pdf"', 'Cache-Control': 'no-store' })
        return res.end(bytes)
      } else if (input.action === 'export') {
        if (!book.doc || input.paper !== book.doc.paper.id) throw new Error('请重新选择论文。')
        const doc = book.doc
        const options = { scope: input.scope, includeTranscript: input.includeTranscript === true }
        if (input.format !== 'html') return send(200, { content: renderMarkdown(doc, options) })
        if (input.scope === 'handwritten') return send(200, { content: renderHtml(doc, options) })
        if (input.includeImages === true) options.pageImages = book.reading.exportImages()
        if (input.includeFigures === true) options.figureImages = await book.reading.figures(input, options.pageImages)
        if (doc !== book.doc) throw new Error('论文已切换，请重新导出。')
        return send(200, { content: renderHtml(doc, options) })
      } else if (input.action !== 'state') book.update(input)
      send(200, book.view(input.since, input.summary))
    } catch (error) {
      const message = /[\u4e00-\u9fff]/.test(error.message) && !error.code ? error.message : '操作未完成，请检查数据与本地存储权限。'
      send(400, { error: message })
    }
  }
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact', path: '/paper-atlas/v1', auth: 'required', handler,
  }), 'paper-atlas: owner API')
}
