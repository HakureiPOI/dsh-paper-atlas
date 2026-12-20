import { pageWords } from './layout.js'
import { paragraph } from './pdf.js'

export function rectangle(value) {
  const { x, y, w, h } = value || {}
  if (![x, y, w, h].every(Number.isFinite) || x < 0 || y < 0 || w < .002 || h < .002 ||
      x + w > 1.000001 || y + h > 1.000001) throw new Error('请在原版页内框选有效区域。')
  return { x, y, w: Math.min(w, 1 - x), h: Math.min(h, 1 - y) }
}

function contains(area, { box }) {
  const x = box.x + box.w / 2, y = box.y + box.h / 2
  return x >= area.x && x <= area.x + area.w && y >= area.y && y <= area.y + area.h
}

function lines(words) {
  const boxes = []
  for (const group of Map.groupBy(words, w => w.line).values()) {
    let x = 1, y = 1, right = 0, bottom = 0
    for (const { box } of group) {
      x = Math.min(x, box.x)
      y = Math.min(y, box.y)
      right = Math.max(right, box.x + box.w)
      bottom = Math.max(bottom, box.y + box.h)
    }
    if (right > x && bottom > y) boxes.push({ x, y, w: right - x, h: bottom - y })
  }
  return boxes
}

export function extractRegion(tsv, area) {
  const words = pageWords(tsv).filter(w => contains(area, w))
  const text = paragraph(words)
  if (!text) throw new Error('框内没有可提取的文字。请扩大范围，扫描件需先做 OCR。')
  if (text.length > 24000) throw new Error('选区文字过长，请缩小范围。')
  return { text, boxes: lines(words) }
}

const compact = text => text.replace(/[\s\u00ad-]/gu, '')

// Use the previous boxes in reading order (including across columns). A
// boundary inside a word can only be interpolated, since TSV has no glyphs.
export function splitRegions(tsv, row, at) {
  const page = pageWords(tsv)
  const words = []
  const seen = new Set()
  for (const box of row.boxes) {
    for (const word of page) {
      if (seen.has(word) || !contains(box, word)) continue
      seen.add(word)
      words.push(word)
    }
  }
  if (compact(words.map(w => w.text).join('')) !== compact(row.text)) {
    throw new Error('无法对齐原文与字框。请先框选整段重新提取，再拆分。')
  }
  const before = [], after = []
  let remaining = compact(row.text.slice(0, at)).length
  for (const word of words) {
    const length = compact(word.text).length
    if (remaining <= 0) after.push(word)
    else if (remaining >= length) before.push(word)
    else {
      const { box } = word
      const w = box.w * remaining / length
      before.push({ ...word, box: { ...box, w } })
      after.push({ ...word, box: { ...box, x: box.x + w, w: box.w - w } })
    }
    remaining -= length
  }
  if (!before.length || !after.length) throw new Error('请在段落中间选择拆分位置。')
  return [lines(before), lines(after)]
}
