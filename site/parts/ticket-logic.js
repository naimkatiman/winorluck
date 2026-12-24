// The words, numbers and marbles on a ticket. No drawing here, so that the Worker and the tests can use it too.
import { find, mixName, monthName } from '../view.js'
import { bins, plan } from '../3d/luck.js'

const year = m => Math.floor(m / 100)
const verdicts = { won: 'Passed the test', luck: 'Could be luck', behind: 'Behind the market' }
const paid = { real: 'After trading costs.', modern: 'With 0.25% trading costs.', low: 'With 0.1% trading costs.' }

/** "0.8 points a year ahead of the market" */
export function lead(points) {
  const far = Math.abs(points).toFixed(1), side = points < 0 ? 'behind' : 'ahead of'
  return `${far === '0.0' ? 'Less than 0.1' : far} points a year ${side} the market`
}

export function ticket(results, state, site = 'winorluck.m-naim.workers.dev') {
  const strategy = find(results, state), r = strategy.costs[state.costs], from = year(results.from), to = year(results.through)
  const share = r.chance > 0.99 ? '>99%' : r.chance < 0.01 ? '<1%' : `${Math.round(r.chance * 100)}%`
  return {
    id: strategy.id, coins: [...state.mix], name: mixName(strategy.ideas), exit: state.exit,
    kind: r.verdict, verdict: verdicts[r.verdict] ?? `Unproven since ${year(results.publicSince)}`,
    share, spoken: share.replace('>', 'more than ').replace('<', 'less than '),
    lead: lead(r.lead), costs: paid[state.costs], small: `Past data ${from} to ${to}. Not advice.`, dated: `Past data to ${monthName(results.through)}. Not advice.`,
    marble: 'Marbles: history without skill. Flag: this strategy.',
    site, month: results.through, ...plan(results.luck[state.costs], r.score, r.chance)
  }
}

/** The whole ticket as sentences, for people who can't see the picture. */
export const say = t => `${t.name}${t.exit ? ', with safety exit' : ''}. ${t.verdict}. Luck did as well ${t.spoken} of the time. ${t.lead}. ${t.costs} ${t.small}`

/** What must be equal before a saved picture may stand for a result: everything that is drawn from the data. */
export const print = t => {
  const piles = Array(bins).fill(0), lucky = Array(bins).fill(0)
  for (const m of t.list) (m.beat ? lucky : piles)[m.bin]++
  return [t.month, t.name, t.exit ? 'exit' : 'stay', t.verdict, t.share, t.lead, t.dated, t.small, t.flag.toFixed(2), piles.join('.'), lucky.join('.')].join('|')
}

