import { basename, dirname } from 'node:path'
import { LlmAdapter } from '@deepseek-ai/dsh-llm'

export const name = 'paper-atlas-test-model'
export const inject = ['llm', 'appReady', 'workspaceRegistry', 'sessionController', 'workspaceController']

function memory(r = 8) {
  const ratio = '1/' + (2048 / r)
  return '秩为 ' + r + ' 时，可训练参数量占原矩阵的 ' + ratio + '。总显存不能按这个比例缩减，因为冻结的权重依然占用显存，激活值还取决于批大小和序列长度。'
}

const rank = 'A 和 B 各有 4096 × r 个参数。秩从 8 增至 16 时，两个矩阵的参数总数从 65,536 增至 131,072，正好翻倍。'
const hint = '本地演示只提供预设回答。请在 Paper Atlas 中粘贴 scripts/fixture/lora.txt 的内容，再试试“追问这个算例”。'

function guide({ pages }) {
  const { number: page, text } = pages[0]
  if (!text.includes('LoRA 用两个小矩阵的乘积表示这个更新量')) {
    return {
      overview: hint,
      sections: [{ title: '已导入的原文', body: '你可以先查看原文，或切换到 LoRA 教学算例。', page, quote: text.slice(0, 60) }],
      questions: ['怎样使用本地演示？'],
    }
  }
  return {
    overview: '本地演示 · 只训练两个小矩阵，怎样得到和原权重一样大的更新量？拖动下方滑块，对比秩为 8 和 16 的两种情况。',
    sections: [
      {
        title: '小矩阵如何改动大矩阵',
        body: '把两个矩阵相乘，内侧的维度 r 被求和消去，外侧的两个 4096 留下。因此计算得到的更新量能直接加到原权重上。',
        page, quote: '忽略缩放系数和偏置，记 ΔW = BA。',
        steps: ['冻结 W0，保留原来的 4096 × 4096 个参数。', '训练 B 和 A，共有 2 × 4096 × r 个参数。', '相乘得到 ΔW，再与 W0 相加。'],
      },
      {
        title: '参数省了，显存也同比例下降吗？', body: memory(), page,
        quote: '可训练参数的比例不能直接代表训练显存的比例。',
      },
    ],
    questions: ['把秩从 8 改成 16，可训练参数如何变化？', '比较训练显存时应该固定哪些条件？'],
    quiz: [{
      question: '当 r = 8 时，A 和 B 合计有多少个可训练参数？',
      choices: ['32,768', '65,536', '16,777,216'], answer: 1,
      explanation: '每个小矩阵有 4096 × 8 个参数。两个矩阵合计 65,536 个。', page,
    }],
  }
}

function reply(options) {
  const message = options.messages.findLast(item => item.role === 'user')
  const prompt = message?.content.find(block => block.type === 'text')?.text ?? ''
  if (options.purpose === 'paper-atlas') {
    const input = JSON.parse(prompt)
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
  console.log('[Paper Atlas] 本地演示已就绪。打开伴读，粘贴 scripts/fixture/lora.txt，勾选使用当前会话模型。')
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
