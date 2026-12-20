import { basename, dirname } from 'node:path'
import { LlmAdapter } from '@deepseek-ai/dsh-llm'
import { bilingual, guide, hint, memory, rank } from './lesson.mjs'

export const name = 'paper-atlas-test-model'
export const inject = ['llm', 'appReady', 'workspaceRegistry', 'sessionController', 'workspaceController']

function reply(options) {
  const message = options.messages.findLast(item => item.role === 'user')
  const prompt = message?.content.find(block => block.type === 'text')?.text ?? ''
  if (options.purpose === 'paper-atlas') {
    const input = JSON.parse(prompt)
    if (Array.isArray(input.segments)) {
      const translations = input.segments.map(({ id, text, target }) => {
        const dest = target === 'en' ? 1 : 0
        const row = bilingual.find(pair => pair[1 - dest] === text)
        return { id, text: row?.[dest] }
      })
      return JSON.stringify({ translations })
    }
    if (input.question === undefined) return JSON.stringify(guide(input))
    return JSON.stringify({
      title: input.question.includes('显存') ? '可训练参数减半，显存也会减半吗？' : '演示笔记 · ' + input.question.slice(0, 48),
      body: input.answer.slice(0, 280), kind: 'discussion', page: input.pages[0]?.number ?? null,
    })
  }
  if (options.purpose) return 'LoRA 低秩更新算例'
  const question = prompt.split('」').at(-1)
  if (question.includes('显存')) {
    const r = Number(/秩\s*r\s*=\s*(\d+)/.exec(question)?.[1])
    const value = [2, 4, 8, 16, 32, 64, 128].includes(r) ? r : 8
    return '本地演示 · ' + memory(value) + ' 对照实验应固定模型、精度、批大小和序列长度。'
  }
  if (/秩|参数|LoRA/i.test(question)) return '本地演示 · ' + rank
  return hint
}

class DemoModel extends LlmAdapter {
  async listModels(provider) {
    return [{ provider, id: 'local-stub', name: 'Paper Atlas 本地演示' }]
  }

  async *stream(options) {
    options.signal?.throwIfAborted()
    const text = reply(options)
    yield { type: 'block-start', index: 0, blockType: 'text' }
    yield { type: 'text-delta', index: 0, text }
    yield { type: 'block-end', index: 0, block: { type: 'text', text } }
    yield { type: 'usage', usage: { inputTokens: 0, outputTokens: 0 } }
    yield { type: 'finish', reason: { kind: 'stop' } }
  }
}

async function prepare(ctx) {
  await ctx.workspaceController.initializeDefault(AbortSignal.timeout(5000))
  const workspace = ctx.workspaceRegistry.list()[0]
  if (workspace && !workspace.sessionIds.length) {
    await ctx.sessionController.create({ workspaceId: workspace.id })
  }
  console.log('[Paper Atlas] 本地演示已就绪。打开伴读，导入 scripts/fixture/lora.pdf 或粘贴 scripts/fixture/lora.txt。')
}

export function apply(ctx) {
  if (!basename(dirname(process.env.DSH_HOME || '')).startsWith('paper-atlas-dev-')) {
    throw new Error('本地演示仅适用于 npm run dev 创建的临时环境。')
  }
  ctx.llm.registerAdapter(['paper-atlas-test'], new DemoModel())
  ctx.effect(() => ctx.appReady.onReady(() => {
    prepare(ctx).catch(error => console.error('[Paper Atlas] 无法准备演示会话', error.message))
  }))
}
