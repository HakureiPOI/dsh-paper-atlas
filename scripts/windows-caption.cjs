const assert = require('node:assert/strict')

// DSH Desktop reserves this entire row for dragging and native window
// controls. A second top-layer element intercepts clicks even over a popover.
module.exports = async function windowsCaption({ page, panel, action, snapshot }) {
  const viewport = page.viewportSize()
  const caption = page.locator('#test-caption')
  const setHeight = height => page.evaluate(height => {
    document.documentElement.style.setProperty('--dsh-windows-titlebar-height', height + 'px')
  }, height)
  const press = async name => {
    const button = action(name)
    await button.waitFor()
    const box = await button.boundingBox()
    const { width, height } = page.viewportSize()
    assert.ok(box.y >= (await caption.boundingBox()).height, name + ' overlaps the Windows titlebar')
    assert.ok(box.x >= 0 && box.x + box.width <= width && box.y + box.height <= height, name + ' outside viewport')
    await button.click()
  }
  await setHeight(44)
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-windows-titlebar', '')
    const row = document.createElement('div')
    row.id = 'test-caption'
    row.popover = 'manual'
    row.style.cssText = 'position:fixed;inset:0 0 auto;margin:0;padding:0;border:0;width:100vw;height:var(--dsh-windows-titlebar-height);background:#555;-webkit-app-region:drag'
    document.body.appendChild(row)
    row.showPopover()
  })
  await press('专注阅读')
  await action('退出专注阅读').waitFor()
  await caption.evaluate(row => { row.hidePopover(); row.showPopover() })
  await page.setViewportSize({ width: 1024, height: 512 })
  await snapshot('windows-focus')
  await press('沉浸阅读')
  await setHeight(58)
  await page.setViewportSize({ width: 320, height: 360 })
  await action('退出沉浸').waitFor()
  assert.equal((await panel.boundingBox()).height, 360 - 58)
  await snapshot('windows-immersive')
  await press('退出沉浸')
  // Touch the actual screen location, with both exit actions visible.
  await press('更多工具')
  await press('沉浸阅读')
  await press('显示阅读工具栏')
  await action('退出专注阅读').waitFor()
  assert.match(await action('退出专注阅读').innerText(), /退出专注/)
  const exit = action('退出沉浸')
  assert.match(await exit.innerText(), /退出沉浸/)
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setTouchEmulationEnabled', { enabled: true })
  await snapshot('windows-toolbar')
  const { x, y, width, height } = await exit.boundingBox()
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x + width / 2, y: y + height / 2 }] })
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await exit.waitFor({ state: 'hidden' })
  await session.detach()
  await press('更多工具')
  await press('阅读快捷键')
  await press('关闭快捷键说明')
  await press('退出专注阅读')
  await page.setViewportSize(viewport)
  await press('专注阅读')
  await press('沉浸阅读')
  // The native caption disappears when the host itself enters full screen.
  await caption.evaluate(row => {
    row.remove()
    document.documentElement.setAttribute('data-fullscreen', '')
  })
  assert.equal((await panel.boundingBox()).y, 0)
  await page.keyboard.press('Escape')
  await action('退出专注阅读').waitFor()
  await page.keyboard.press('Escape')
  await action('专注阅读').waitFor()
  await page.evaluate(() => {
    const root = document.documentElement
    root.removeAttribute('data-fullscreen')
    root.removeAttribute('data-windows-titlebar')
    root.style.removeProperty('--dsh-windows-titlebar-height')
  })
}
