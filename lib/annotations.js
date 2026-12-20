import { randomUUID } from 'node:crypto'

export const annotationColors = new Map([
  ['yellow', ['黄色', '#ffe17e']], ['mint', ['绿色', '#93e6bd']],
  ['blue', ['蓝色', '#98ceff']], ['pink', ['粉色', '#ffaac5']],
])

// Merge only adjacent words on the same printed line. A gap between
// columns must never turn into a highlight over unrelated content.
function lineBoxes(words) {
  const boxes = []
  let last, line
  for (const { x, y, w, h, line: next } of words) {
    if (last && line === next && x <= last.x + last.w + h && x + w >= last.x - h &&
        y < last.y + last.h && y + h > last.y) {
      const right = Math.max(last.x + last.w, x + w), bottom = Math.max(last.y + last.h, y + h)
      last.x = Math.min(last.x, x)
      last.y = Math.min(last.y, y)
      last.w = right - last.x
      last.h = bottom - last.y
    } else {
      line = next
      last = { x, y, w, h }
      boxes.push(last)
    }
  }
  return boxes
}

function anchor(layout, { page, source, start, end, i, quote }, words) {
  const rows = layout.pages.find(p => p.number === page)?.rows
  if (!rows || !Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start ||
      typeof quote !== 'string' || !quote.trim() || quote.length > 2500) throw new Error('请选择 1 到 2500 字的原文。')
  if (source === 'text' && Number.isInteger(i)) {
    const row = rows[i]
    if (row && ['title', 'heading', 'meta', 'body', 'caption'].includes(row.kind) &&
        end <= row.text.length && row.text.slice(start, end) === quote) {
      return { source, page, i, quote, start, end, textStart: start }
    }
  }
  if (source === 'pdf' && words && end <= words.length && end - start <= 500) {
    const span = words.slice(start, end)
    const text = span.map((w, j) => (j && !w.joined ? ' ' : '') + w.text).join('')
    if (text === quote) {
      const first = span[0], x = first.x + first.w / 2, y = first.y + first.h / 2
      const index = rows.findIndex(r => (r.crop ? [r.crop] : r.boxes)?.some(b =>
        b.x <= x && b.x + b.w >= x && b.y <= y && b.y + b.h >= y))
      const result = { source, page, i: Math.max(0, index), quote, start, end, boxes: lineBoxes(span) }
      // Project into reflowed text only when the physical start has a
      // matching paragraph and no other occurrence can be confused with it.
      const row = rows[index]
      const at = row?.text.indexOf(quote)
      if (at >= 0 && row.text.lastIndexOf(quote) === at) result.textStart = at
      return result
    }
  }
  throw new Error('无法核对原文位置，请重新选择。')
}

export function annotationOrder(a, b) {
  return a.page - b.page || a.i - b.i ||
    (a.source === b.source ? a.start - b.start : a.source === 'pdf' ? -1 : 1)
}

// Client input never supplies stored coordinates. Updates may change only
// the color and comment, with a revision check for a second open tab.
export function changeAnnotations(doc, input, words) {
  const entries = doc.annotations ?? []
  const { id, revision, color, comment } = input
  const previous = entries.find(a => a.id === id)
  if (id !== undefined || input.remove) {
    if (!previous || previous.page !== input.page || previous.revision !== revision) {
      throw new Error('批注已变化，请重新打开。')
    }
    if (input.remove === true) return entries.filter(a => a !== previous)
  }
  if (!annotationColors.has(color) || typeof comment !== 'string' || comment.length > 4000) {
    throw new Error('请检查高亮颜色和批注长度。')
  }
  const fields = { color, comment: comment.trim(), revision: (previous?.revision ?? 0) + 1 }
  if (previous) return entries.map(a => a === previous ? { ...a, ...fields } : a)
  if (entries.length >= 500) throw new Error('每篇论文最多保留 500 条批注。')
  const entry = { ...anchor(doc.layout, input, words), ...fields, id: randomUUID(), createdAt: Date.now() }
  return [...entries, entry].sort(annotationOrder)
}
