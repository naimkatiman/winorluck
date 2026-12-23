// The paper-money contest: Gemini against a plain rule and against holding the market.
// The rules are in CONTEST.md. Everything here is plain code; Gemini only answers FULL or HALF.
import { createHash } from 'node:crypto'
import { inMarket } from './strategies.js'
import { perYear } from './stats.js'

export const share = { FULL: 1, HALF: 0.5 }
export const cost = 0.0025, votes = 3, testAfter = 60, firstDay = 20, lastDay = 25
const pct = x => Number((x * 100).toFixed(2)) + 0
const point = x => Number((x * 100).toFixed(1)) + 0
export const nextMonth = m => (m % 100 === 12 ? m + 89 : m + 1)
const names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const name = m => `${names[m % 100 - 1]} ${Math.floor(m / 100)}`

/** The month to decide for: the next one, from the 20th to the 25th. On other days: null. */
export function monthToDecide(date) {
  if (date.getUTCDate() < firstDay || date.getUTCDate() > lastDay) return null
  return nextMonth(date.getUTCFullYear() * 100 + date.getUTCMonth() + 1)
}

/** The figures that Gemini sees, in percent. Rounded summaries only, because the library's data may not be passed on. */
export function factsOf(data) {
  const all = [...data.history, ...data.market], level = [1]
  for (const r of all) level.push(level.at(-1) * (1 + r))
  const end = level.at(-1), back = n => Math.round((end / level.at(-1 - n) - 1) * 100) + 0
  const average = level.slice(-10).reduce((a, b) => a + b, 0) / 10
  const swing = r => { const m = r.reduce((a, b) => a + b, 0) / r.length; return Math.round(Math.sqrt(r.reduce((a, x) => a + (x - m) ** 2, 0) / (r.length - 1) * 12) * 100) }
  return {
    through: data.months.at(-1), above: end > average, gap: Number(((end / average - 1) * 100).toFixed(1)) + 0,
    return3: back(3), return6: back(6), return12: back(12), fromTop: Math.round((end / level.reduce((a, b) => Math.max(a, b)) - 1) * 100) + 0,
    swing12: swing(all.slice(-12)), swingUsual: swing(data.market), bills12: Number((data.cash.slice(-12).reduce((g, x) => g * (1 + x), 1) * 100 - 100).toFixed(1))
  }
}
export const ruleChoice = facts => facts.above ? 'FULL' : 'HALF'

export const system = `You take part in a public experiment with paper money. Once a month you choose how much of a portfolio is in the whole US stock market for the next month.
FULL means 100% in the market. HALF means 50% in the market and 50% in Treasury bills.
You are compared with always holding the market, with a plain trend rule, and with a fixed mix that has the same average share of stocks as you. So being cautious is not enough: the timing must help.
Moving costs 0.25% of the value moved. The figures are late: they usually miss the last two months before the month you decide for.
Use only the figures supplied. Give one short, plain sentence as your reason. Name no company, product or fund, and give no advice to the reader.`

export const question = (month, f) => `Decide for ${name(month)}. All figures describe the total US stock market, with dividends, up to the end of ${name(f.through)}.
- Compared with its average over the last 10 month-ends: ${f.gap}% (${f.above ? 'above' : 'below or equal'})
- Return over the last 3 months: ${f.return3}%
- Return over the last 6 months: ${f.return6}%
- Return over the last 12 months: ${f.return12}%
- Distance from its highest month-end ever: ${f.fromTop}%
- Size of its swings over the last 12 months, per year: ${f.swing12}% (usual since 1963: ${f.swingUsual}%)
- Return on Treasury bills over the last 12 months: ${f.bills12}%
FULL or HALF?`

/** The data as it looks when a month is decided on time: without the last two months before it. */
export function dataFor(month, data) {
  let end = data.months.length
  while (end && nextMonth(nextMonth(nextMonth(data.months[end - 1]))) > month) end--
  return { ...data, months: data.months.slice(0, end), market: data.market.slice(0, end), cash: data.cash.slice(0, end) }
}

const silentMonths = 3
const isSilent = r => !r.votes
/**
 * Adds this month's decision. `answers` holds three { choice, reason, model, cost }, or fewer when Gemini did not finish.
 * `ruleFor(month)` gives the plain rule's choice for a month in which this job did not run.
 */
export function decide(contest, month, facts, answers, { today = null, ruleFor = () => ruleChoice(facts) } = {}) {
  const rows = [...contest.rows], complete = answers.length === votes
  if (contest.closed || rows.at(-1)?.month >= month) throw Error('This month is already decided, or the contest is closed.')
  if (!rows.length && !complete) return { ...contest, pending: null } // the contest starts with the first complete answer
  const silent = (m, rule, partial) => rows.push({ month: m, decided: today, facts: null, votes: null, partial, ai: rows.at(-1).ai, rule, reason: null, model: null, spent: null, score: null })
  const ended = () => rows.length > silentMonths && rows.slice(-silentMonths).every(isSilent)
  const result = () => ({ ...contest, rows, pending: null, closed: ended() ? 'Gemini gave no answer for three months in a row.' : null })
  while (rows.length && nextMonth(rows.at(-1).month) < month) {
    const missed = nextMonth(rows.at(-1).month)
    silent(missed, ruleFor(missed), [])
    if (ended()) return result()
  }
  if (complete) {
    const choice = answers.filter(a => a.choice === 'FULL').length * 2 > votes ? 'FULL' : 'HALF'
    rows.push({ month, decided: today, facts, votes: answers.map(a => a.choice), partial: null, ai: choice, rule: ruleChoice(facts), reason: answers.find(a => a.choice === choice).reason, model: answers[0].model ?? null, spent: Number(answers.reduce((a, x) => a + (x.cost ?? 0), 0).toFixed(5)), score: null })
  } else silent(month, ruleChoice(facts), answers.map(a => a.choice))
  return result()
}

/** Monthly returns of a player that puts `shares[i]` in the market in month i. It starts fully invested. */
export function play(shares, market, cash) {
  let held = 1
  return shares.map((want, i) => {
    const gross = want * market[i] + (1 - want) * cash[i], r = gross - cost * Math.abs(want - held)
    held = want * (1 + market[i]) / (1 + gross)
    return r
  })
}

/** The one test, after 60 months: is the timing better than the same choices started in other months? */
export function judge(choices, market, cash) {
  const shares = choices.map(c => share[c]), n = shares.length, average = shares.reduce((a, b) => a + b, 0) / n
  const same = perYear(play(shares.map(() => average), market, cash)), leadOf = s => perYear(play(s, market, cash)) - same
  const real = leadOf(shares)
  let asGood = 0
  for (let k = 0; k < n; k++) if (leadOf([...shares.slice(k), ...shares.slice(0, k)]) >= real - 1e-12) asGood++
  const chance = Number((asGood / n).toFixed(3))
  return { lead: pct(real), overHold: pct(perYear(play(shares, market, cash)) - perYear(market)), averageShare: Math.round(average * 100), chance, passed: real > 0 && asGood / n <= 0.05 }
}

/** Scores months whose returns are now known: the lead over the market, in points. A score, once written, is never changed.
 * One decimal only: with two, a month at HALF would give away the library's own figure for the market. */
export function scoreContest(contest, data) {
  if (!contest.rows.length) return contest
  const at = data.months.indexOf(contest.rows[0].month)
  if (at < 0) return contest
  const known = Math.min(contest.rows.length, data.months.length - at), part = contest.rows.slice(0, known)
  const market = data.market.slice(at, at + known), cash = data.cash.slice(at, at + known)
  part.forEach((r, i) => { if (r.month !== data.months[at + i]) throw Error('A contest month is missing.') })
  const ai = play(part.map(r => share[r.ai]), market, cash), rule = play(part.map(r => share[r.rule]), market, cash)
  const rows = contest.rows.map((r, i) => i < known && !r.score ? { ...r, score: { ai: point(ai[i] - market[i]), rule: point(rule[i] - market[i]) } } : r)
  const verdict = contest.verdict ?? (known >= testAfter ? judge(part.slice(0, testAfter).map(r => r.ai), market.slice(0, testAfter), cash.slice(0, testAfter)) : null)
  return { ...contest, rows, verdict }
}

/**
 * A fingerprint of everything that must not change during the contest. It runs the real code on made-up data,
 * so a change in the figures, the plain rule, the scoring, the test, the dates or the question changes it.
 */
export function fingerprint(body) {
  const n = 72, made = k => Array.from({ length: n }, (_, i) => ((i * 7919 + k * 31) % 101 - 44) / 1000)
  const months = [202001]; while (months.length < n) months.push(nextMonth(months.at(-1)))
  const cash = months.map((_, i) => (i % 5) / 2000), history = Array.from({ length: 24 }, (_, i) => ((i * 37) % 19 - 8) / 400)
  const up = { months, market: [...made(1).slice(0, -1), 0.12], cash, history }, down = { ...up, market: [...made(2).slice(0, -1), -0.25] }
  const next = nextMonth(months.at(-1)), after = nextMonth(nextMonth(next)), said = c => [...c].map(x => ({ choice: x === 'F' ? 'FULL' : 'HALF', reason: x, model: 'm', cost: 0.001 }))
  const start = { rows: [], verdict: null, closed: null, pending: null }
  let c = decide(start, 202002, factsOf(up), said('FHF')), closing = c
  for (let i = 1; i < 66; i++) c = decide(c, nextMonth(c.rows.at(-1).month), factsOf(i % 3 ? up : down), i % 7 === 3 ? said('F') : said(i % 4 ? 'FFH' : 'HHF'))
  closing = decide(closing, 202008, factsOf(up), said('FFF'), { ruleFor: m => ruleChoice(factsOf(dataFor(m, { ...down, months }))) })
  const lists = Array.from({ length: 12 }, (_, k) => made(3).slice(0, 60).map((x, i) => (x + (up.market[i] * k) / 6 > 0.002 ? 'FULL' : 'HALF')))
  const seen = [
    [up, down].map(d => { const f = factsOf(d); return [f, ruleChoice(f), body(system, question(after, f)), factsOf(dataFor(next, d))] }),
    lists.map(l => judge(l, up.market.slice(0, 60), cash.slice(0, 60))), scoreContest(c, up), closing,
    [19, 20, 25, 26].map(d => monthToDecide(new Date(Date.UTC(2026, 11, d)))), votes, testAfter
  ]
  return createHash('sha256').update(JSON.stringify(seen)).digest('hex')
}

/** For tests: the plain rule must be the site's own safety-exit signal. */
export const signalNext = data => inMarket([...data.market, 0], data.history).at(-1)
