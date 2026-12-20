// Only materialized, visible messages. Never copy tool results or hidden reasoning.
function visible(blocks) {
  if (!Array.isArray(blocks)) return ''
  return blocks.filter(b => b.type === 'text' && typeof b.text === 'string')
    .map(b => b.text).join('\n').trim()
}

export function observeTurns(onStart, onComplete) {
  const drafts = new WeakMap()
  return function observe(session, event) {
    if (session.header?.origin === 'subagent') return
    const { type, data } = event
    if (type === 'turn/start') {
      drafts.set(session, { question: '', answer: '', turn: data.turn })
      return
    }
    const draft = drafts.get(session)
    if (!draft || (data.turn != null && data.turn !== draft.turn)) return
    if (type === 'user/message' && data.source?.kind === 'user') {
      const text = visible(data.content)
      if (!text) return
      if (!draft.question) draft.target = onStart(session.id, text)
      draft.question = [draft.question, text].filter(Boolean).join('\n').slice(0, 6000)
    } else if (type === 'assistant/message' && !data.interrupted) {
      const text = visible(data.message?.content)
      if (text) draft.answer = text.slice(0, 14000)
    } else if (type === 'turn/end') {
      drafts.delete(session)
      if (data.reason?.kind === 'completed' && data.turn === draft.turn && draft.question && draft.answer) {
        const { target, ...turn } = draft
        onComplete(session.id, { ...turn, seq: event.seq, createdAt: event.time }, target)
      }
    }
  }
}
