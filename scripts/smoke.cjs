// Optional test using Playwright and Chrome. No external model or live user profile.
const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const { copyFileSync, mkdtempSync, readFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { pathToFileURL } = require('node:url')
const { setTimeout: sleep } = require('node:timers/promises')
const { chromium } = require('playwright')

const started = Promise.withResolvers()
const server = spawn(process.execPath, ['scripts/dev.js', '--no-open', '--patch', 'scripts/fixture/workspace.yml'], {
  stdio: ['ignore', 'pipe', 'pipe'],
})
const output = mkdtempSync(join(tmpdir(), 'paper-atlas-smoke-'))
const redact = line => line.replace(/https?:\/\/[^\s"'<>]+/g, '[local URL]').replace(/[A-Za-z0-9_-]{30,}/g, '…')
for (const stream of [server.stdout, server.stderr]) {
  stream.on('data', buf => {
    const text = buf.toString().replace(/\x1b\[[0-9;]*m/g, '')
    const url = text.match(/http:\/\/127\.0\.0\.1:\d+\/[^\s"'<>]*/)?.[0]
    if (url) started.resolve(url)
    if (/error|failed|无法|找不到/i.test(text)) console.error(redact(text))
  })
}
server.on('exit', () => started.reject(Error('DSH stopped')))

async function run() {
  const url = await Promise.race([started.promise, sleep(20000, null, { ref: false })])
  if (!url) throw Error('No DSH Web entry')
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_BIN || undefined })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, locale: 'zh-CN' })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.setDefaultTimeout(12000)
    const click = label => page.getByText(label, { exact: true }).first().click()
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    const input = page.locator('[contenteditable=true]:visible').first()
    const next = page.getByText('继续', { exact: true }).first()
    // The first-run notice mounts over an already-rendered composer.
    await next.waitFor({ timeout: 4000 }).catch(() => {})
    if (await next.isVisible()) await next.click()
    await input.waitFor()
    await sleep(800)
    await input.fill('我想讨论 arXiv:2106.09685')
    await input.press('Enter')
    const panel = page.locator('.paper-atlas')
    await panel.getByText('Paper Atlas', { exact: true }).waitFor()
    assert.equal(await panel.getByLabel('arXiv 链接或编号', { exact: true }).inputValue(), '2106.09685')
    await click('粘贴正文')
    await panel.getByLabel('论文正文', { exact: true }).fill(readFileSync('scripts/fixture/lora.txt', 'utf8'))
    await click('开始伴读')
    await panel.getByText('理解自测', { exact: true }).waitFor()
    await click('B. 65,536')
    await panel.getByText(/答对了/).waitFor()
    await panel.locator('input[type=range]').press('ArrowRight')
    await click('追问这个算例')
    await input.getByText(/PaperAtlas:/).first().waitFor()
    await input.press('Enter')
    await click('笔记 1')
    await panel.getByText(/轮 · 模型整理/).first().waitFor()
    assert.ok(await panel.evaluate(el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth))

    for (const [label, ext] of [['下载 Markdown', 'md'], ['下载 HTML', 'html']]) {
      const [download] = await Promise.all([page.waitForEvent('download'), click(label)])
      const path = join(output, 'lora.' + ext)
      await download.saveAs(path)
      const content = readFileSync(path, 'utf8')
      assert.match(content, /阅读笔记/)
      assert.match(content, /r = 16/)
      assert.match(content, /显存也会减半吗/)
      assert.doesNotMatch(content, /PaperAtlas:[a-f0-9]{24}/)
    }

    const offline = await browser.newPage({ viewport: { width: 375, height: 820 } })
    await offline.context().setOffline(true)
    await offline.goto(pathToFileURL(join(output, 'lora.html')).href)
    await offline.locator('#search').fill('不存在的术语zzz')
    assert.match(await offline.locator('#results').innerText(), /找到 0 项/)
    await offline.locator('#search').fill('')
    await offline.locator('a[href="#page-1"]').first().click()
    await offline.locator('#page-1[open]').waitFor()
    await offline.locator('#review input[type=checkbox]').first().check()
    assert.match(await offline.locator('output').innerText(), /已复习 1/)
    await offline.locator('button[data-rank]').first().click()
    assert.match(await offline.locator('#result').innerText(), /131,072/)
    await click('回放 r = 16')
    await panel.locator('[aria-valuetext="秩 16"]').waitFor()
    await panel.getByText(/原文 · 第 1 页/).first().click()
    await panel.locator('article.pa-reading mark').waitFor()
    await click('摘录到笔记')
    await click('保存笔记')
    await panel.getByText('笔记 2', { exact: true }).waitFor()
    assert.deepEqual(errors, [])
    if (process.env.PAPER_ATLAS_EXAMPLES) {
      for (const ext of ['md', 'html']) {
        const file = 'lora.' + ext
        copyFileSync(join(output, file), join(process.env.PAPER_ATLAS_EXAMPLES, file))
      }
    }
    console.log('DSH Web 伴读、自测、自动记录、两种下载和离线回放通过。')
  } catch (error) {
    const tab = browser.contexts()[0]?.pages()[0]
    if (tab) console.error(redact((await tab.locator('body').innerText()).slice(-800)))
    throw error
  } finally {
    await browser.close()
  }
}

run().catch(error => {
  console.error(redact(error.stack))
  process.exitCode = 1
}).finally(() => {
  server.kill('SIGTERM')
  rmSync(output, { recursive: true, force: true })
})
