// Asks Gemini 4 Hydrogen through OpenRouter. No packages. The key comes from the environment and is never printed.
export const model = 'google/gemini-4-hydrogen'
const url = 'https://openrouter.ai/api/v1/chat/completions'
const again = new Set([408, 429, 500, 502, 503, 504, 524, 529])

export const body = (system, user) => ({
  model,
  messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
  reasoning: { effort: 'low', exclude: true },
  max_tokens: 8000, // thinking and answer together
  service_tier: 'default',
  response_format: { type: 'json_schema', json_schema: { name: 'decision', strict: true, schema: {
    type: 'object', additionalProperties: false, required: ['choice', 'reason'],
    properties: { choice: { type: 'string', enum: ['FULL', 'HALF'] }, reason: { type: 'string', description: 'One short, plain sentence that uses only the figures supplied.' } }
  } } },
  // One host, so answers stay comparable, and never at a higher price (dollars per million tokens).
  provider: { only: ['google-vertex'], require_parameters: true, max_price: { prompt: 1.5, completion: 7.5 } }
})

/** The schema is a request, not a guarantee, so the answer is checked again here. */
export function readAnswer(text) {
  const a = JSON.parse(text)
  if (a?.choice !== 'FULL' && a?.choice !== 'HALF') throw Error('The answer is neither FULL nor HALF.')
  if (typeof a.reason !== 'string') throw Error('The answer has no reason.')
  const reason = a.reason.replace(/[\p{C}\s]+/gu, ' ').trim()
  if (!reason) throw Error('The answer has no reason.')
  return { choice: a.choice, reason: reason.length > 240 ? reason.slice(0, 239).trimEnd() + '…' : reason }
}

const fail = (message, retry, wait = 0) => Object.assign(Error(message), { retry, wait })

async function once(key, text, request) {
  let response, raw
  try {
    response = await request(url, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: text, signal: AbortSignal.timeout(90_000) })
    raw = await response.text()
  } catch (e) { throw fail(`No connection: ${e.name}`, true) }
  const wait = Math.min(Number(response.headers.get('retry-after')) || 0, 60) * 1000
  let reply
  try { reply = JSON.parse(raw) } catch { throw fail(`HTTP ${response.status}: not JSON`, response.ok || again.has(response.status), wait) }
  const first = reply?.choices?.[0], error = reply?.error ?? first?.error // an error can arrive with HTTP 200
  if (!response.ok || error) {
    const code = Number(error?.code) || response.status
    throw fail(`OpenRouter ${code}: ${String(error?.message ?? 'no message').slice(0, 200)}`, again.has(code) || code === 200 || (code === 402 && wait > 0), wait)
  }
  if (!first) throw fail('An empty reply.', true)
  if (first.finish_reason !== 'stop') throw fail(`The reply stopped early: ${first.finish_reason}`, first.finish_reason === 'error')
  if (!/^google\/gemini-4-hydrogen(-\d{8})?$/.test(reply.model)) throw fail('Another model answered.', false)
  let answer
  try { answer = readAnswer(first.message?.content) } catch (e) { throw fail(`Unusable answer: ${e.message.slice(0, 100)}`, true) }
  return { ...answer, model: reply.model, cost: Number(reply.usage?.cost) || 0 }
}

/** One answer, with up to three tries. */
export async function ask(system, user, { key, request = fetch, pause = 4000 }) {
  const text = JSON.stringify(body(system, user))
  for (let i = 1; ; i++) {
    try { return await once(key, text, request) } catch (e) {
      if (!e.retry || i === 3) throw e
      await new Promise(r => setTimeout(r, Math.max(e.wait, pause * i)))
    }
  }
}
