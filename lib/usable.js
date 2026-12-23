// Is this really a complete set of results? The website shows nothing that fails this.
import { ideas, labels } from '../site/view.js'
import { costs, mixes, strategyId } from './strategies.js'

const number = x => typeof x === 'number' && Number.isFinite(x)
const month = x => Number.isInteger(x) && x > 190000 && x < 220000 && x % 100 >= 1 && x % 100 <= 12
const ids = [false, true].flatMap(exit => mixes.map(mix => strategyId(mix, exit)))

export function usable(results, board) {
  try {
    const { strategies, decades, market } = results
    return [results.from, results.through, results.publicSince, board.first].every(month)
      && [market.perYear, market.drop, market.grown].every(number)
      && decades.length > 0 && decades.every(d => /^\d{4}(s|–\d\d)$/.test(d))
      && strategies.length === ids.length && strategies.every((s, i) => s.id === ids[i] && s.exit === s.id.endsWith('-x')
        && s.ideas.map(x => ideas[x].letter).join('') === s.id.replace('-x', '')
        && Object.keys(costs).every(c => {
          const r = s.costs[c]
          return ['perYear', 'lead', 'drop', 'chance', 'recentLead', 'recentChance', 'ahead10', 'worst10', 'grown'].every(k => number(r[k]))
            && Object.hasOwn(labels, r.verdict) && r.decades.length === decades.length && [...r.decades, ...r.line].every(number) && r.line.length > 100
        }))
      && /^\d{4}-\d\d-\d\d$/.test(board.locked) && board.strategies.length > 0 && board.strategies.every(id => ids.includes(id))
      && board.rows.every(row => month(row.month) && board.strategies.every(id => number(row[id])))
  } catch { return false }
}
