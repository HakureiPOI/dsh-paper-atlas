import assert from 'node:assert/strict'
import childProcess from 'node:child_process'
import { readFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { PassThrough } from 'node:stream'
import test from 'node:test'
import { pdfLayout } from '../lib/layout.js'

const pdf = Buffer.from('%PDF-1.4 mock')

// Each array below represents a Poppler flow, which may span many paragraphs.
function mockLayout(t, pages, inks = []) {
  const lines = []
  const previews = pages.map((blocks, i) => {
    const add = (level, b, line, word, x, y, w, h, text) =>
      lines.push([level, i + 1, 0, b, line, word, x, y, w, h, 100, text].join('\t'))
    add(1, 0, 0, 0, 0, 0, 600, 800, '###PAGE###')
    blocks.forEach((block, b) => {
      add(3, b, 0, 0, 0, 0, 600, 800, '###FLOW###')
      block.forEach(([x, y, text, h = 10], line) => {
        text.split(' ').forEach((word, j) => {
          add(5, b, line, j, x, y, word.length * 4, h, word)
          x += word.length * 4 + 3
        })
      })
    })
    const gray = Buffer.alloc(150 * 200, 255)
    for (const [x, y, w, h] of inks[i] || []) {
      for (let r = Math.floor(y / 4); r < (y + h) / 4; r++) gray.fill(20, r * 150 + Math.floor(x / 4), r * 150 + Math.ceil((x + w) / 4))
    }
    return Buffer.concat([Buffer.from('P5\n150 200\n255\n'), gray])
  })
  const mock = t.mock.method(childProcess, 'execFile', (_command, args, _opts, done) => {
    const stdin = new PassThrough()
    stdin.once('finish', () => {
      const first = Number(args[args.indexOf('-f') + 1]), last = Number(args[args.indexOf('-l') + 1])
      done(null, args.includes('-gray') ? Buffer.concat(previews.slice(first - 1, last)) : lines.join('\n'), '')
    })
    return { stdin }
  })
  syncBuiltinESMExports()
  t.after(() => { mock.mock.restore(); syncBuiltinESMExports() })
  return mock
}

test('a natural paragraph has its own line rectangles and the next column follows the left column', async t => {
  mockLayout(t, [[
    [[52, 108, 'These observations are collected over several consecutive days'],
      [42, 121, 'and each record contains the time and location of observation.'],
      [52, 134, 'The second measurement is assigned to a different location'],
      [42, 147, 'and can be distinguished from the previous measurement.']],
    [[320, 83, '2.1 Summer observations', 13]],
    [[320, 108, 'The right column has longer descriptions of observations'],
      [320, 121, 'taken on different days in the same area over the summer'],
      [320, 134, 'and summarized with the other observations for the season.']],
    [[42, 83, '1 Introduction', 13]],
  ]])
  const [{ rows }] = await pdfLayout(pdf, 1)
  assert.deepEqual(rows.map(r => r.kind), ['heading', 'body', 'body', 'heading', 'body'])
  assert.equal(rows[3].level, 2)
  assert.deepEqual(rows.map(r => r.boxes.length), [1, 2, 2, 1, 3])
  assert.ok(rows[1].boxes.at(-1).y + rows[1].boxes.at(-1).h < rows[2].boxes[0].y)
  assert.ok(rows[1].boxes.every(b => b.x + b.w < .5))
  assert.match(rows[2].text, /^The second/)
})

test('a numbered inline subsection has a separate target ending at the last heading word', async t => {
  mockLayout(t, [[
    [[40, 220, '3.2.2 Sampling interval. We then observe individual leaves'],
      [40, 233, 'at regular intervals over the course of the experiment.']],
  ]])
  const [{ rows }] = await pdfLayout(pdf, 1)
  assert.deepEqual(rows.map(r => r.kind), ['heading', 'body'])
  assert.equal(rows[0].level, 3)
  assert.equal(rows[0].text, '3.2.2 Sampling interval.')
  assert.equal(rows[1].text, 'We then observe individual leaves at regular intervals over the course of the experiment.')
  assert.ok(rows[0].boxes[0].x + rows[0].boxes[0].w < rows[1].boxes[0].x)
})

test('running matter and figure labels are absent from prose, while author metadata, captions and image regions survive', async t => {
  const margins = n => [[[42, 32, 'Field notes, Helsinki, Finland', 8]], [[393, 32, 'Helen Li and Sam Kim', 8]], [[295, 756, String(n), 8]]]
  mockLayout(t, [
    [...margins(1), [[42, 82, 'Measuring spring light in a forest', 19]], [[220, 123, 'Helen Li and Sam Kim']],
      [[42, 156, 'Abstract', 13]], [[42, 180, 'We compare the light measured throughout the day by sensors at each of the three locations.']]],
    [...margins(2), [[180, 96, 'Phase 1: Measurements near the forest edge', 12]],
      [[76, 154, 'North sensor']], [[376, 154, 'South sensor']],
      [[186, 245, 'Figure 1: Sensor placement at the forest edge.', 12]],
      [[42, 288, '2 Observations', 13]], [[42, 314, 'Figure 1 shows where each sensor was placed during the tests.']],
      [[42, 381, 'Table 1: Results of the experiment.']],
      [[72, 416, 'Position']], [[222, 416, 'Seconds']], [[72, 446, 'Ridge']], [[222, 446, '1234']],
      [[42, 509, 'The amount of light measured at each sensor is compared with earlier observations.']]],
  ], [[], [[44, 70, 508, 152], [42, 400, 236, 70]]])
  const [first, second] = await pdfLayout(pdf, 2)
  assert.deepEqual(first.rows.map(r => r.kind), ['title', 'meta', 'heading', 'body'])
  assert.deepEqual(second.rows.map(r => r.kind), ['figure', 'caption', 'heading', 'body', 'caption', 'figure', 'body'])
  assert.doesNotMatch(second.rows.map(r => r.text).join(' '), /Phase|North sensor|South sensor|Seconds|1234|Ridge|Helen|Field notes/)
  assert.match(second.rows[3].text, /^Figure 1 shows/)
  const [graphic, table] = second.rows.filter(r => r.kind === 'figure')
  assert.equal(graphic.text, '')
  assert.ok(graphic.crop.w > .84 && graphic.crop.y < .09 && graphic.crop.y + graphic.crop.h < .30)
  assert.ok(table.crop.w < .46 && table.crop.y > .48 && table.crop.y + table.crop.h < .61)
})

test('uncaptioned vector artwork is retained as a crop between natural paragraphs', {
  skip: !/-tsv\b/.test(childProcess.spawnSync('pdftotext', ['-h'], { encoding: 'utf8' }).stderr) ||
    childProcess.spawnSync('pdftoppm', ['-v']).status !== 0,
}, async () => {
  const bytes = readFileSync(new URL('../scripts/fixture/lora.pdf', import.meta.url))
  const [{ rows, aspect }] = await pdfLayout(bytes, 1)
  assert.ok(Math.abs(aspect - 560 / 756) < .001)
  const index = rows.findIndex(r => r.kind === 'figure')
  assert.match(rows[index - 1].text, /^Ignoring/)
  assert.equal(rows[index + 1].text, 'Calculation')
  assert.ok(rows[index].crop.w > .84 && rows[index].crop.h > .2)
  assert.ok(rows[index].crop.y > .42 && rows[index].crop.y + rows[index].crop.h < .68)
})

test('invalid page counts and aborted imports never start layout work', async t => {
  const mock = mockLayout(t, [])
  for (const count of [0, 501, -1, 1.5]) await assert.rejects(pdfLayout(pdf, count), /页数/)
  await assert.rejects(pdfLayout(pdf, 3, AbortSignal.abort()), { name: 'AbortError' })
  assert.equal(mock.mock.callCount(), 0)
})

test('very long paragraphs stay intact and a figure reference mid-paragraph is not a caption', async t => {
  const first = Array.from({ length: 22 }, (_, i) =>
    [40, 132 + i * 13, i === 12 ? 'Figure 3. The data represent observations under consistent conditions.' :
      'The timing of individual observations is kept constant throughout the study.'])
  mockLayout(t, [[[...first, [52, 418, 'This paragraph starts at an indentation within the same PDF block.']]]])
  const [{ rows }] = await pdfLayout(pdf, 1)
  assert.equal(rows.length, 2)
  assert.equal(rows[0].kind, 'body')
  assert.equal(rows[0].boxes.length, 22)
  assert.ok(rows[0].text.length > 1400)
  assert.match(rows[0].text, /Figure 3\./)
  assert.ok(rows[1].boxes[0].y > rows[0].boxes.at(-1).y)
})

test('short cap heights can mark section numbers, while decimals and paragraph tails are not headings', async t => {
  mockLayout(t, [[
    [[42, 110, '3.2', 6]], [[70, 110, 'Weighted observations', 6]],
    [[42, 131, 'A series of observations is collected separately for each month.'],
      [42, 143, '0.78 and 0.81 are the resulting values in this final'],
      [42, 155, 'evaluation.']],
    [[42, 670, '9', 6]], [[60, 670, 'Summary and future directions', 6]],
    [[42, 695, 'We aim to compare several stations over a much longer period.']],
  ]])
  const [{ rows }] = await pdfLayout(pdf, 1)
  assert.deepEqual(rows.filter(r => r.kind === 'heading').map(r => r.text),
    ['3.2 Weighted observations', '9 Summary and future directions'])
  assert.match(rows[1].text, /0\.78 and 0\.81/)
})

test('a clipped figure label overprinted on prose does not form a new paragraph', async t => {
  mockLayout(t, [[
    [[42, 170, 'Figure 1: Sample distribution.']],
    [[42, 206, 'The observations were noted at neighboring stations in spring.'],
      [42, 219, 'We examine how long it took the instruments to give a reading.']],
    [[115, 207, 'D , D , …, D', 8]],
    [[42, 252, 'The range A, B, …, Z is recorded in the paper as well.']],
  ]], [[[40, 70, 450, 80]]])
  const [{ rows }] = await pdfLayout(pdf, 1)
  const body = rows.map(r => r.text).join(' ')
  assert.doesNotMatch(body, /D , D/)
  assert.match(body, /A, B, …, Z/)
})
