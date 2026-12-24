// What a shared address shows in other apps: the ticket of its strategy, or the usual picture.
// Only known choices count, and every word is written here: nothing from the address is repeated.
import { costNames, readState, writeState } from '../site/view.js'
import { print, say, ticket } from '../site/parts/ticket-logic.js'

/** The choice in an address, or null if there is none or if it is not exactly one of ours. */
export function chosen(query) {
  const q = new URLSearchParams(query), get = name => q.getAll(name)
  const [mix, exit, costs] = ['mix', 'exit', 'costs'].map(get)
  if (mix.length !== 1 || exit.length > 1 || costs.length > 1) return null
  if (!/^[rcpq]{1,4}$/.test(mix[0]) || new Set(mix[0]).size !== mix[0].length) return null
  if (exit.length && exit[0] !== '1' || costs.length && !Object.hasOwn(costNames, costs[0])) return null
  return readState(query)
}

/** A short mark of everything a ticket shows. A saved picture with another mark is old. */
export function mark(t) {
  let h = 0x811c9dc5
  for (const c of print(t)) h = Math.imul(h ^ c.codePointAt(0), 0x01000193) >>> 0
  return h.toString(16).padStart(8, '0')
}
export const pictureName = (id, month) => `${id}-${month}.jpg`

/** `saved`: site/tickets/index.json, the pictures made by scripts/tickets.cjs. */
export function share(site, results, query, saved) {
  const state = chosen(query)
  if (!state) return null
  const t = ticket(results, state), small = t.verdict[0].toLowerCase() + t.verdict.slice(1)
  // A picture is only used if it shows the same month and the same numbers as this page. They are drawn with the real costs.
  const fits = state.costs === 'real' && saved?.month === results.through && saved.marks?.[t.id] === mark(t)
  return {
    title: `${t.name}${t.exit ? ', with safety exit' : ''}: ${small}`,
    description: `Luck did as well ${t.spoken} of the time. ${t.lead}. ${t.costs} ${t.small}`,
    url: `${site.url}/${writeState(state)}`,
    image: fits ? `${site.url}/tickets/${pictureName(t.id, saved.month)}` : null, alt: fits ? say(t) : null
  }
}
