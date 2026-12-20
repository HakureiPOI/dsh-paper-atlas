import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { portablePdf } from '../lib/portable/index.js'

const bytes = readFileSync(new URL('../scripts/fixture/references.pdf', import.meta.url))

test('PDFium keeps printed link labels, adjacent citation context and original page numbers', async () => {
  const xml = await portablePdf(bytes, { op: 'links', last: 4 })
  assert.deepEqual([...xml.matchAll(/<page number="(\d+)"/g)].map(m => m[1]), ['1', '2', '3', '4'])
  assert.equal(xml.match(/<a href=/g).length, 12)
  assert.match(xml, /<a href="-\.html#2">Figure 1<\/a>/)
  assert.match(xml, /\[<a href="-\.html#4">1<\/a>, 2\]/)
  assert.match(xml, /\[1, <a href="-\.html#4">2<\/a>\]/)
})

test('PDFium accepts local GoTo actions only and never turns external actions into document links', async () => {
  // Keep the byte offsets in the fixture's cross-reference table intact.
  let data = bytes.toString('latin1')
  function edit(original, action) {
    assert.ok(data.includes(original) && action.length <= original.length)
    data = data.replace(original, action.padEnd(original.length))
  }
  edit('/Contents (Figure 1) /Dest [ 13 0 R /XYZ 0 582 0 ]', '/A << /S /GoTo /D [ 13 0 R /Fit ] >>')
  edit('/Contents (Section 2) /Dest [ 13 0 R /XYZ 0 683 0 ]', '/A << /S /URI /URI (https://example.org/) >>')
  edit('/Contents (Table 1) /Dest [ 13 0 R /XYZ 0 264 0 ]', '/A << /S /GoToR /F (x) /D [ 1 /Fit ] >>')
  const xml = await portablePdf(Buffer.from(data, 'latin1'), { op: 'links', last: 1 })
  assert.equal(xml.match(/<a href=/g).length, 6)
  assert.match(xml, /<a href="-\.html#2">Figure 1<\/a>/)
  assert.doesNotMatch(xml, /example\.org|>(?:Section 2|Table 1)<\/a>/)
})
