// Is this really a complete set of results? The website shows nothing that fails this.
import { ideas, labels } from '../site/view.js'
import { bins } from '../site/3d/luck.js'
import { costs, mixes, strategyId } from './strategies.js'

const number = x => typeof x === 'number' && Number.isFinite(x)
const month = x => Number.isInteger(x) && x > 190000 && x < 220000 && x % 100 >= 1 && x % 100 <= 12
const ids = [false, true].flatMap(exit => mixes.map(mix => strategyId(mix, exit)))

const text = (x, most) => typeof x === 'string' && x.length <= most
const choice = x => x === 'FULL' || x === 'HALF'

export function usableContest(contest) {
  try {
    const { rows, verdict, closed, fingerprint } = contest
    return text(fingerprint, 64) && Array.isArray(rows) && (closed === null || text(closed, 200))
      && (verdict === null || (number(verdict.lead) && number(verdict.overHold) && number(verdict.chance) && typeof verdict.passed === 'boolean'))
      && rows.every((r, i) => month(r.month) && (!i || r.month > rows[i - 1].month) && choice(r.ai) && choice(r.rule)
        && (r.reason === null || text(r.reason, 240)) && (r.votes === null || (r.votes.length === 3 && r.votes.every(choice)))
        && (r.score === null || (number(r.score.ai) && number(r.score.rule))))
  } catch { return false }
}

export function usable(results, board) {
  try {
    const { strategies, decades, market } = results
    return [results.from, results.through, results.publicSince, board.first].every(month)
      && [market.perYear, market.drop, market.grown].every(number)
      && Object.keys(costs).every(c => results.luck[c].length === bins && results.luck[c].every(x => number(x) && x >= 0) && results.luck[c].some(x => x > 0))
      && decades.length > 0 && decades.every(d => /^\d{4}(s|–\d\d)$/.test(d))
      && strategies.length === ids.length && strategies.every((s, i) => s.id === ids[i] && s.exit === s.id.endsWith('-x')
        && s.ideas.map(x => ideas[x].letter).join('') === s.id.replace('-x', '')
        && Object.keys(costs).every(c => {
          const r = s.costs[c]
          return ['perYear', 'lead', 'drop', 'chance', 'recentLead', 'recentChance', 'ahead10', 'worst10', 'grown', 'score'].every(k => number(r[k]))
            && Object.hasOwn(labels, r.verdict) && r.decades.length === decades.length && [...r.decades, ...r.line].every(number) && r.line.length > 100
        }))
      && /^\d{4}-\d\d-\d\d$/.test(board.locked) && board.strategies.length > 0 && board.strategies.every(id => ids.includes(id))
      && board.rows.every(row => month(row.month) && board.strategies.every(id => number(row[id])))
      && (board.all ?? []).every((row, i, all) => month(row.month) && (!i || row.month > all[i - 1].month) && ids.every(id => number(row[id])))
  } catch { return false }
}
