const assert = require('node:assert/strict')

module.exports = async function typography({ page, panel, snapshot }) {
  const settings = panel.locator('.pa-type')
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('paper-atlas:typography')))
  assert.deepEqual(await read(), { face: 'serif', leading: 'normal', gap: 'normal', measure: 'full' })
  const pick = (field, value) => settings.getByRole('group', { name: field }).getByRole('button', { name: value, exact: true }).click()
  const width = px => panel.evaluate((el, px) => { el.style.width = px }, px)
  const sample = panel.locator('.pa-reading .is-body').filter({ hasText: 'Ignoring the scaling factor' }).first()
  const measure = () => sample.evaluate(row => {
    const view = row.closest('.pa-text-view')
    const rect = row.getBoundingClientRect()
    const en = getComputedStyle(row.querySelector('[lang=en]'))
    const zh = getComputedStyle(row.querySelector('[lang=zh]'))
    const pdf = document.querySelector('.pa-paper-view')
    return {
      shift: (view.getBoundingClientRect().top - rect.top) / rect.height,
      face: en.fontFamily, en: parseFloat(en.lineHeight), zh: parseFloat(zh.lineHeight),
      gap: parseFloat(getComputedStyle(row).marginBottom), width: rect.width, pdf: pdf.scrollTop,
    }
  })
  await width('340px')
  assert.ok(await settings.evaluate(el => el.scrollWidth <= el.clientWidth))
  await sample.evaluate(row => {
    const view = row.closest('.pa-text-view')
    const r = row.getBoundingClientRect()
    view.scrollTop += r.top - view.getBoundingClientRect().top + r.height / 4
  })
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
  const before = await measure()
  assert.ok(Math.abs(before.shift - .25) < .01)
  await pick('字体', '无衬线')
  await pick('段距', '大')
  await pick('行距', '舒展')
  await pick('行宽', '窄')
  const after = await measure()
  assert.notEqual(after.face, before.face)
  assert.ok(after.en > before.en && after.zh > before.zh && after.gap > before.gap)
  assert.ok(after.width < before.width)
  assert.ok(Math.abs(after.shift - before.shift) < .01)
  assert.equal(after.pdf, before.pdf)
  await snapshot('typography-narrow')
  await width('')
  await snapshot('typography')
  assert.deepEqual(await read(), { face: 'sans', leading: 'loose', gap: 'large', measure: 'narrow' })
  await pick('行距', '紧凑')
  await pick('段距', '小')
  await pick('行宽', '满栏')
  const compact = await measure()
  assert.ok(compact.en < before.en && compact.zh < before.zh && compact.gap < before.gap)
  await settings.getByRole('button', { name: '重置排版' }).click()
  await settings.getByText('18px').waitFor()
  assert.equal((await measure()).face, before.face)
  assert.deepEqual(await read(), { face: 'serif', leading: 'normal', gap: 'normal', measure: 'normal' })
  assert.equal(await settings.getByRole('button', { name: '暖纸' }).getAttribute('aria-pressed'), 'true')
  await settings.getByRole('button', { name: '放大字号' }).click()
}
