import { articleRows } from './translation.js'

// Count the same units the translator validates. Page numbers, crops, code and
// other verbatim copies must not inflate progress. Headings may repeat.
export function chapters(doc) {
  const { entries, outline } = articleRows(doc.layout.pages, doc.translations)
  const groups = new Map()
  for (const { chapter, section, number, index, hit } of entries) {
    if (!groups.has(chapter)) groups.set(chapter, {
      id: chapter, title: section || (outline.length ? '篇首' : '全文'),
      anchor: number + '-' + index, from: number, total: 0, done: 0,
    })
    const group = groups.get(chapter)
    group.to = number
    group.total++
    if (hit) group.done++
  }
  return [...groups.values()]
}

export function startLog(doc, chapter, replace) {
  const log = doc.translationLog ??= {
    calls: 0, repairs: 0, reported: 0, input: 0, output: 0, recent: [],
  }
  log.job = { status: 'running', chapter, replace }
  return log
}

// A provider can send multiple snapshots for one request. Only the final
// reported total counts, including a genuine 0. Never estimate missing usage.
export function recordCall(log, info) {
  const call = { ...info, id: ++log.calls }
  if (info.repairing) log.repairs++
  log.recent.unshift(call)
  log.recent.length = Math.min(log.recent.length, 20)
  return usage => {
    const { inputTokens: input, outputTokens: output } = usage || {}
    if (![input, output].every(n => Number.isSafeInteger(n) && n >= 0)) return
    if (call.input === undefined) log.reported++
    log.input += input - (call.input ?? 0)
    log.output += output - (call.output ?? 0)
    Object.assign(call, { input, output })
  }
}
