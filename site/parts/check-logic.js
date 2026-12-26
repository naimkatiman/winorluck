// "Could it be luck?" for a visitor's own strategy. Plain arithmetic, used by the build, the browser and the tests.
import { minus } from '../view.js'

const logGamma = x => {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5]
  const t = x + 5.5 - (x + 0.5) * Math.log(x + 5.5)
  return -t + Math.log(2.5066282746310005 * c.reduce((a, v, i) => a + v / (x + 1 + i), 1.000000000190015) / x)
}

/** The regularised incomplete beta function, by continued fraction. */
function beta(x, a, b) {
  if (x <= 0) return 0
  if (x >= 1) return 1
  if (x > (a + 1) / (a + b + 2)) return 1 - beta(1 - x, b, a)
  const front = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log1p(-x)) / a
  const safe = v => Math.abs(v) < 1e-300 ? 1e-300 : v
  let c = 1, d = 1 / safe(1 - (a + b) * x / (a + 1)), h = d
  for (let m = 1; m < 300; m++) {
    for (const k of [m * (b - m) * x / ((a + 2 * m - 1) * (a + 2 * m)), -(a + m) * (a + b + m) * x / ((a + 2 * m) * (a + 2 * m + 1))]) {
      d = 1 / safe(1 + k * d); c = safe(1 + k / c); h *= d * c
    }
    if (Math.abs(d * c - 1) < 1e-12) break
  }
  return front * h
}

/** How often luck alone scores `t` or more (Student's t, one side). */
export const tail = (t, df) => { const half = beta(df / (df + t * t), df / 2, 0.5) / 2; return t > 0 ? half : 1 - half }
/** The best of `tries` lucky results: how often it is at least this good. */
export const bestOf = (p, tries) => p >= 1 ? 1 : -Math.expm1(tries * Math.log1p(-p))

function solve(f, low, high) { // f falls from above zero to below it
  for (let i = 0; i < 80; i++) { const mid = (low + high) / 2; if (f(mid) > 0) low = mid; else high = mid }
  return (low + high) / 2
}

export const pass = 0.05

/**
 * `mean` and `swing` describe one month or one trade, `n` counts them, `tries` counts the versions tested.
 * `df` is lower than n - 1 when neighbouring results move together.
 * `bet` holds the share of wins, the average win and the average loss of typed trades. Those have exact odds, which can be
 * much worse than the t-test says when wins are small and losses large. The less flattering of the two counts.
 */
export function judge({ mean, swing, n, tries, df = n - 1, bet }) {
  const error = swing / Math.sqrt(n), level = Math.abs(mean) <= 1e-9 * swing, score = level ? 0 : mean / error
  const fair = bet && bet.loss / (bet.win + bet.loss) // the share of wins that makes no money
  const exact = (share, m) => share <= 0 ? 1 : beta(fair, m * share, m * (1 - share) + 1)
  const aloneAt = m => Math.max(tail(score / Math.sqrt(n) * Math.sqrt(m), Math.max(1, df * m / n)), bet ? exact(bet.wins, m) : 0)
  const chanceAt = m => bestOf(aloneAt(m), tries), alone = aloneAt(n), chance = bestOf(alone, tries)
  let luckBest = solve(t => bestOf(tail(t, df), tries) - 0.5, -20, 1e4) * error
  if (bet) { const share = solve(x => bestOf(exact(x, n), tries) - 0.5, 0, 1); luckBest = Math.max(luckBest, share * bet.win - (1 - share) * bet.loss) }
  const long = 1e7, ahead = mean > 0 && !level // `needed`: where this same result would pass, if it carried on for longer
  return {
    score, df, alone, chance, luckBest,
    needed: ahead && chanceAt(long) <= pass ? solve(m => chanceAt(m) - pass, 2, long) : Infinity,
    verdict: level ? 'level' : !ahead ? 'behind' : chance <= pass ? 'pass' : 'luck'
  }
}

/** Average and swing of a list. Neighbours that move together count as less evidence, so results are grouped in blocks. */
export function summarise(list) {
  const n = list.length, mean = list.reduce((a, b) => a + b, 0) / n, block = Math.max(1, Math.round(Math.cbrt(n)))
  const plain = list.reduce((a, x) => a + (x - mean) ** 2, 0) / (n - 1)
  let sum = 0, total = 0
  for (let j = 0; j < block; j++) sum += list[j] - mean
  for (let s = 0; s < n; s++) { total += sum * sum; sum += list[(s + block) % n] - list[s] }
  const grouped = total / n / block * n / (n - block)
  return { n, mean, swing: Math.sqrt(Math.max(plain, grouped)), df: Math.max(1, n / block - 1) }
}

// Units that may stand on one side of a number. Any other word stops the reading: "Loss 60" is not +60.
const unit = '(?:(?:US|HK|NZ|[ACSR])?[$€£¥₹]|RM|Rp|R|pips?|points?|pts|ticks?|USD[TC]?|EUR|GBP|JPY|MYR|SGD|AUD|CAD|CHF|NZD|HKD|INR|IDR|THB|CNY|SEK|NOK|DKK|PLN|ZAR|BTC|ETH)'
const dressed = new RegExp(`^([+-]?) ?(${unit}?) ?([+-]?) ?([\\d.](?:[\\d., \\u00a0\\u202f]*[\\d.])?) ?(${unit}?) ?(%?) ?(-?)$`, 'i')
const wrapped = new RegExp(`^(${unit}?) ?\\((.*)\\) ?(${unit}?)$`, 'i')
// Commas and spaces only count as thousands in full groups of three, so "3 -207" and "35,20" are not one number.
const grouped = /^[1-9]\d{0,2}([ ,\u00a0\u202f])\d{3}(\1\d{3})*(\.\d*)?$/

/** One number with its unit: { value, digits, percent, money }, or null. A minus may stand before or after it, or be brackets. */
function parse(text) {
  const t = text.trim().replace(/^"(.*)"$/, '$1').replace(/[−–‐‑]/g, '-').replace(/ {2,}/g, ' ').trim()
  if (t.length > 40) return null
  const around = wrapped.exec(t), parts = dressed.exec(around ? around[2] : t)
  if (!parts) return null
  const [, before, left, inner, body, right, percent, after] = parts, units = [around?.[1], left, right, around?.[3]].filter(Boolean)
  const signs = before + inner + after + (around ? '-' : ''), digits = grouped.test(body) ? body.replace(/[ ,\u00a0\u202f]/g, '') : body
  if (signs.length > 1 || units.length + (percent ? 1 : 0) > 1 || !/^(\d+\.?\d*|\.\d+)$/.test(digits)) return null
  return { value: (signs === '-' ? -1 : 1) * Number(digits), digits, percent: Boolean(percent), money: units.length > 0 }
}

/**
 * Reads one pasted column: one number a line, or the reason why not. It never picks a column out of a table, because a wrong
 * pick gives a wrong verdict. `returns` are percentages by month, where every line counts; in a list of trades, a line without a number may be left out.
 */
function readColumn(text, returns) {
  const lines = text.trim().split(/\r?\n/).map(l => l.trim()), found = [], where = returns ? 'Paste one number a line: the return of each month.' : 'Paste one number a line: the profit or loss of each trade.'
  let heading = '', skipped = 0, total = false
  for (const [i, line] of lines.entries()) {
    const x = parse(line), shown = line.slice(0, 40)
    if (x) { found.push(x); continue }
    if (/##|#(REF|VALUE|N\/A|DIV\/0|NAME|NUM)/.test(shown)) return { error: 'Some cells show an error or ####. Make the column wider or fix them, then copy again.' }
    if (!found.length && i < 2 && /^\W*[a-z]/i.test(line) && !/\d[.,]?\d*\W*$/.test(shown.replace(/(S&P|nasdaq|russell|ftse|stoxx|nikkei|dax|topix|msci)\D?\d+/i, ''))) { heading += ` ${shown}`; continue }
    if (i === lines.length - 1 && found.length >= 20 && /^\W*(grand )?(total|sum|net profit|average|mean)\b/i.test(line)) { total = true; continue }
    if (!returns && !/\d/.test(line)) { skipped++; continue }
    if (!line) return { error: `Line ${i + 1} is empty. Every month needs a number, so that both lists stay side by side.` }
    if (/^\W*\d+,\d{1,2}\W*$/.test(shown) || (/\d,\d/.test(shown) && !/\d\.\d/.test(shown) && !/[a-z\t;]/i.test(shown))) return { error: `Write decimals with a point, like 1.8, and one number a line. We couldn’t read “${shown}”.` }
    return { error: `${where} In a spreadsheet, copy only that column, as plain numbers. We couldn’t read “${shown}”.` }
  }
  if (skipped > (found.length + skipped) / 10) return { error: `${where} ${skipped} lines have no number.` }
  const named = heading.replace(/\b(total|price|nav|account|equity) returns?\b|\breturns? on equity\b|\baccount currency\b|\bclosed\b|\btotal (?=p ?[&/] ?l|profit)/gi, '')
  if (/balance|equity|cumul|\bcum\b|drawdown|\bdd\b|total|running|to date|account|\bliq|\bnav\b|value|price|close/i.test(named)) return { error: `The heading “${heading.trim()}” sounds like a balance, a price or a running total. ${where} If these are single results, delete the heading and try again.` }
  // "1.250" beside "300" may be a thousand written with a point.
  const digits = found.map(x => x.digits), thousand = /^[1-9]\d{0,2}\.\d{3}$/
  if (digits.some(d => thousand.test(d)) && digits.some(d => !d.includes('.')) && digits.every(d => thousand.test(d) || !d.includes('.'))) return { error: 'We can’t tell if a point means decimals or thousands. Leave out marks in thousands. If the point is a decimal, write whole numbers with one too, like -1.0.' }
  const list = found.map(x => x.value), last = list.at(-1), before = list.slice(0, -1), sum = before.reduce((p, x) => p + x, 0)
  // A sum under the column is not a result. It has to be the largest number too, so that a real last result stays.
  // Shown numbers are rounded, so the sum may be a little off. Small whole numbers, such as results in R, are exact.
  const places = Math.max(...digits.slice(-20).map(d => d.split('.')[1]?.length ?? 0)), exact = !places && before.every(x => Math.abs(x) < 20), loose = exact ? 0 : Math.sqrt(list.length) * 10 ** -places
  const summed = !total && list.length > 20 && Math.abs(sum - last) <= Math.max(1e-9, loose) && before.every(x => Math.abs(x) < Math.abs(last))
  if (summed && !returns) { total = true; list.pop() } // for months, the other list tells
  const mean = list.reduce((p, x) => p + x, 0) / list.length
  let steps = 0, spread = 0
  list.forEach((x, i) => { spread += (x - mean) ** 2; if (i) steps += (x - list[i - 1]) ** 2 })
  // Single results jump about. In a running total each number is close to the one before it: 0.6 catches 93% of them at 36
  // results and nearly all from 60 up, and lets long winning and losing streaks through.
  const smooth = list.length >= 20 && spread > 0 && steps / spread < 0.6
  return { list, heading, skipped, total, summed, smooth, percent: found.some(x => x.percent), money: found.some(x => x.money) }
}

const steady = 'Each number is close to the one before it. That looks like a running balance or a sorted list. Paste single results, in the order they happened.'
const few = (n, least, noun) => ({ error: `We could read ${n} ${noun}${n === 1 ? '' : 's'}. This needs at least ${least}, one a line, and more is better.` })

function readTrades(text) {
  const c = readColumn(text, false), { list } = c
  if (c.error) return c
  if (list.length < 20) return few(list.length, 20, 'trade')
  if (list.every(x => x === list[0])) return { error: 'Every trade has the same result, so there is nothing to test.' }
  if (!list.some(x => x < 0)) return { error: 'There is no losing trade in this list. Losses need a minus sign. If it truly never lost, this test can’t help: the losses haven’t come yet.' }
  if (c.smooth) return { error: steady }
  const won = list.filter(x => x > 0).length
  return { ...summarise(list), skipped: c.skipped, total: c.total, sum: list.reduce((a, x) => a + x, 0), won, lost: list.filter(x => x < 0).length, wins: won / list.length * 100 }
}

/** Monthly returns as shares: 0.018 for 1.8%. */
function readReturns(text) {
  const c = readColumn(text, true), { list } = c
  if (c.error) return c
  if (c.money) return { error: 'These look like amounts of money. Paste each month’s return in percent.' }
  if (list.length < 24) return few(list.length, 24, 'month')
  if (list.length > 2400) return { error: 'That is more than 200 years of months. Paste monthly returns, not daily ones.' }
  if (c.smooth || !list.some(x => x < 0)) return { error: c.smooth ? steady : 'There is no month with a loss. Losses need a minus sign, and the list must hold returns, not prices or balances.' }
  const sizes = list.map(Math.abs).filter(x => x > 0).sort((a, b) => a - b), usual = sizes[sizes.length >> 1], small = !c.percent && sizes.at(-1) <= 3
  if (small && usual >= 0.1 && usual < 0.5) return { error: `We can’t tell if ${usual} means ${usual}% or ${Math.round(usual * 100)}%. Add a % sign to the numbers.` }
  const one = small && usual < 0.1 ? 1 : 100
  if (list.some(x => x / one <= -1)) return { error: `One month shows a loss of 100% or more. ${one === 1 ? 'If your numbers are in percent, add a % sign to them.' : 'Paste monthly returns, not prices or balances.'}` }
  if (usual / one > 0.5) return { error: 'These look like prices or balances. Paste each month’s return in percent.' }
  return { list: list.map(x => x / one), total: c.total, summed: c.summed, shares: one === 1 }
}

/** Reads pasted results. Trades: one profit or loss a line. Months: your returns in one list and the market's in another. */
export function readPaste(text, kind, market = '') {
  if (kind === 'trades') return readTrades(text)
  const mine = readReturns(text)
  if (mine.error) return { error: `Your returns: ${mine.error}` }
  if (!market.trim()) return { error: 'Paste the market’s returns for the same months into the second box.' }
  const theirs = readReturns(market)
  if (theirs.error) return { error: `The market’s returns: ${theirs.error}` }
  // The last number is only taken as a sum when both lists end in one, or when the lists then match.
  const [a, b] = [mine.list.length, theirs.list.length], cut = x => { x.list.pop(); x.total = true }
  if (mine.summed && (theirs.summed ? a === b : a === b + 1)) cut(mine)
  if (theirs.summed && (mine.summed ? a === b : b === a + 1)) cut(theirs)
  const n = mine.list.length
  if (theirs.list.length !== n) return { error: `You pasted ${n} months of your own and ${theirs.list.length} of the market’s. Both lists need the same months.` }
  const yearly = l => Math.expm1(l.reduce((a, x) => a + Math.log1p(x), 0) / n * 12) * 100, s = summarise(mine.list.map((x, i) => (Math.log1p(x) - Math.log1p(theirs.list[i])) * 100))
  return s.swing > 1e-9 ? { ...s, yours: yearly(mine.list), market: yearly(theirs.list), total: mine.total || theirs.total, shares: mine.shares || theirs.shares } : { error: 'Your returns are the same as the market’s, so there is nothing to test.' }
}

/** What was read, so that a visitor can compare it with their own figures. */
export function pasteNote(s, kind) {
  const left = (s.skipped ? ` We left out ${s.skipped} ${s.skipped === 1 ? 'line' : 'lines'} without a number.` : '') + (s.total ? ' We left out the last line, because it is the total.' : '')
  const show = k => x => minus(x.toLocaleString('en-US', { minimumFractionDigits: k, maximumFractionDigits: k })), one = show(1), two = show(2)
  return kind === 'trades' ? `Read ${many(s.n)} trades: ${many(s.won)} won, ${many(s.lost)} lost, ${two(s.sum)} in total. Does that match yours?${left}`
    : `Read ${many(s.n)} months. Compounded, you made ${one(s.yours)}% a year and the market ${one(s.market)}%. Does that match yours?${s.shares ? ' We read 0.01 as 1%. If you meant 0.01%, add % signs.' : ''}${left}`
}

// What the form holds. `df` only comes from pasted results.
export const forms = {
  stocks: { lead: [4, -100, 200], years: [5, 1, 200], swing: [8, 0.1, 300] },
  trades: { count: [100, 10, 1e6], wins: [55, 1, 99], win: [1, 0.0001, 1e9], loss: [1, 0.0001, 1e9] }
}
export const startTries = 20
const clean = (value, [start, low, high]) => { const x = Number(value); return value === null || value === '' || !Number.isFinite(x) ? start : Math.min(high, Math.max(low, x)) }

export function readCheck(query) {
  const q = new URLSearchParams(query), kind = q.get('type') === 'trades' ? 'trades' : 'stocks'
  const state = { kind, tries: Math.round(clean(q.get('tries'), [startTries, 1, 1e5])) }
  // Pasted months are measured, not typed, so their lead and swing can be outside what the form accepts.
  const measured = kind === 'stocks' && q.has('df') && { lead: [4, -1e5, 1e5], swing: [8, 1e-9, 1e5] }
  for (const [name, rule] of Object.entries({ ...forms[kind], ...measured })) state[name] = clean(q.get(name), rule)
  if (kind === 'trades') state.count = Math.round(state.count)
  // A link made from pasted trades holds their average and swing.
  if (kind === 'trades' && q.has('average') && q.has('spread')) { state.average = clean(q.get('average'), [0, -1e9, 1e9]); state.spread = clean(q.get('spread'), [1, 1e-9, 1e9]) }
  if (state.average !== undefined && q.has('wins')) state.wins = clean(q.get('wins'), [50, 0, 100])
  if (q.has('df')) state.df = clean(q.get('df'), [30, 1, 1e6])
  return state
}
export const short = x => String(Number(Number(x).toPrecision(5)))
export function writeCheck(s) {
  const pasted = s.average !== undefined, names = pasted ? ['count', 'average', 'spread', 'wins'] : Object.keys(forms[s.kind])
  return '?' + new URLSearchParams({ type: s.kind, ...Object.fromEntries(names.map(n => [n, n === 'count' ? String(s[n]) : short(s[n])])), tries: s.tries, ...(s.df && { df: short(s.df) }) })
}
/** Turns pasted results into the same few numbers the form holds. */
export const fromPaste = (kind, s, tries) => kind === 'trades'
  ? { kind, tries, count: s.n, average: s.mean, spread: s.swing, wins: s.wins, df: s.df }
  : { kind, tries, lead: s.mean * 12, years: s.n / 12, swing: s.swing * Math.sqrt(12), df: s.df }

export function test(s) {
  const more = s.df && { df: s.df }
  if (s.kind === 'stocks') return judge({ mean: s.lead / 12, swing: s.swing / Math.sqrt(12), n: s.years * 12, tries: s.tries, ...more })
  if (s.average !== undefined) return judge({ mean: s.average, swing: s.spread, n: s.count, tries: s.tries, ...more })
  const w = s.wins / 100
  return judge({ mean: w * s.win - (1 - w) * s.loss, swing: Math.sqrt(w * (1 - w)) * (s.win + s.loss), n: s.count, tries: s.tries, bet: { wins: w, win: s.win, loss: s.loss } })
}

/** In words. A result that just fails must not read "5%", because 5% passes. */
export const percent = p => p > 0.99 ? 'more than 99%' : p < 0.01 ? 'less than 1%' : p > pass && p < pass + 0.005 ? `${Math.ceil(p * 1000) / 10}%` : `${Math.round(p * 100)}%`
const many = x => x.toLocaleString('en-US', { maximumFractionDigits: 0 })
const plain = x => minus(Math.abs(x) >= 100 ? many(x) : Number(x.toPrecision(2)).toString())
const length = s => s.kind === 'trades' ? many(s.count) : String(Number(s.years.toFixed(1))), span = s => `${length(s)} ${s.kind === 'trades' ? 'trades' : length(s) === '1' ? 'year' : 'years'}`

export function needed(s, r) {
  if (r.verdict === 'behind' || r.verdict === 'level') return ['No length', 'It has to be ahead first']
  if (r.verdict === 'pass') return ['Passes now', `${span(s)} is enough at this pace`]
  const have = `At the same pace. You have ${length(s)}`
  if (s.kind === 'trades') return [Number.isFinite(r.needed) ? `${many(Math.ceil(r.needed / 10) * 10)} trades` : '10 million+ trades', have]
  return [r.needed > 12e3 ? '1,000+ years' : `${Math.ceil(r.needed / 12)} ${r.needed <= 12 ? 'year' : 'years'}`, have]
}

export function checkVerdictHTML(s, r) {
  const goal = s.kind === 'trades' ? 'makes money' : 'beats the market', ideas = s.tries === 1 ? 'one idea that has no edge' : `${many(s.tries)} ideas that have no edge`
  const line = s.tries === 1 ? `Test ${ideas} over ${span(s)}, and it still looks at least this good ${percent(r.chance)} of the time.` : `Test ${ideas} over ${span(s)}, and the best of them still looks at least this good ${percent(r.chance)} of the time.`
  const next = s.average === undefined ? 'Change the numbers above to see what a real edge would need to look like.' : 'Paste it again when it is ahead.'
  const [title, text] = {
    behind: [s.kind === 'trades' ? 'It lost money, so there is no edge to test.' : 'It trailed the market, so there is no edge to test.', next],
    level: [s.kind === 'trades' ? 'It broke even, so there is no edge to test.' : 'It only matched the market, so there is no edge to test.', next],
    luck: ['This could be luck.', `${line} That is too often to call it skill.`],
    pass: ['This is hard to explain by luck.', `${line} That doesn’t prove it ${goal}. Check the list below for what this test can’t see.`]
  }[r.verdict]
  // Systems that hide a rare big loss fool every test of this kind. See `npm run calibrate:check`.
  const hidden = s.kind === 'trades' && ['luck', 'pass'].includes(r.verdict) && s.wins >= 85 ? '<p class="warn"><b>Careful: it wins almost every time.</b> Many small wins with a rare big loss can fool this test, because the big loss may not have come yet. Grid and martingale systems look like this.</p>' : ''
  return `<h2>${title}</h2><p>${text}</p>${hidden}`
}

export function checkFiguresHTML(s, r) {
  const row = (name, main, note) => `<div><dt>${name}</dt><dd><b>${main}</b><span>${note}</span></dd></div>`, [length, have] = needed(s, r)
  const cash = s.kind === 'trades', best = s.tries === 1 ? 0 : r.luckBest * (cash ? 1 : 12) // one try with no edge averages nothing
  return row('Luck does this well', r.chance > 0.99 ? '99%+' : r.chance < 0.01 ? 'Under 1%' : percent(r.chance), 'To pass: 5% or less')
    + row('With a single try', r.alone > 0.99 ? '99%+' : r.alone < 0.01 ? 'Under 1%' : percent(r.alone), `You said ${many(s.tries)}`)
    + row('Luck’s usual best', `${best > 0 ? '+' : ''}${plain(best)}`, cash ? 'Average a trade, with no edge' : 'Points a year, with no edge')
    + row('To pass this check', length, have)
}

export const setName = s => s.tries === 1 ? 'one idea' : `the best of ${many(s.tries)} ideas`

const marbles = 125, wide = 200

/**
 * 125 marbles, each standing for one lucky set of tries, dropped where its best result lands. The flag is yours.
 * The marble columns start at the flag, so every marble past it did at least as well.
 */
export function pile(s, r) {
  const at = p => { // the score that a share `p` of lucky sets stays under
    let low = -60, high = 1e3
    for (let i = 0; i < 44; i++) { const mid = (low + high) / 2; if (tail(mid, r.df) > -Math.expm1(Math.log(p) / s.tries)) low = mid; else high = mid }
    return low
  }
  const beat = Math.round(r.chance * marbles), scores = Array.from({ length: marbles }, (_, i) => at((i + 0.5) / marbles))
  // Very far flags stand at the edge, so the marbles stay large enough to see.
  const middle = scores[62], spread = scores[104] - scores[20], flag = Math.max(middle - 3.4 * spread, Math.min(middle + 3.4 * spread, r.score))
  const low = Math.min(scores[0], flag) , high = Math.max(Math.min(scores.at(-1), middle + 3.4 * spread), flag)
  for (let columns = 22; ; columns++) {
    const size = (high - low) / (columns - 2), start = flag - Math.ceil((flag - low) / size + 0.5) * size, d = wide / columns, heights = Array(columns).fill(0)
    const edge = Math.round((flag - start) / size), balls = scores.map((x, i) => {
      const past = i >= marbles - beat
      let c = Math.floor((x - start) / size); c = past ? Math.max(c, edge) : Math.min(c, edge - 1)
      c = Math.min(columns - 1, Math.max(0, c))
      return { c, past, row: heights[c]++ }
    })
    if (Math.max(...heights) * d <= 86 || columns > 60) return { d, balls, beat, flag: edge * d }
  }
}

export function checkChartHTML(s, r) {
  const { d, balls, flag } = pile(s, r), floor = 108, n = x => +x.toFixed(2), left = flag > wide / 2
  return `<svg viewBox="0 0 ${wide} 112" role="img" aria-label="125 marbles, each a lucky set of tries. The orange ones did at least as well as yours: luck does that ${percent(r.chance)} of the time.">
<defs><radialGradient id="m0" cx=".36" cy=".3" r=".75"><stop offset="0" class="m-shine"/><stop offset=".55" class="m-glass"/><stop offset="1" class="m-edge"/></radialGradient><radialGradient id="m1" cx=".36" cy=".3" r=".75"><stop offset="0" stop-color="#ffd0a6"/><stop offset=".4" stop-color="#ff7a1f"/><stop offset="1" stop-color="#b93f00"/></radialGradient></defs>
${balls.map(b => `<circle cx="${n((b.c + 0.5) * d)}" cy="${n(floor - (b.row + 0.5) * d)}" r="${n(d * 0.48)}" fill="url(#m${b.past ? 1 : 0})"/>`).join('')}
<rect x="0" y="${floor}" width="${wide}" height="3" rx="1.5" class="shelf"/><path d="M${n(flag)} ${floor}V4" class="pole"/><path d="M${n(flag)} 4l${left ? -20 : 20} 7l${left ? 20 : -20} 7z" class="flag"/><text x="${n(flag + (left ? -23 : 23))}" y="13.5" text-anchor="${left ? 'end' : 'start'}" class="yours">Yours</text></svg>`
}
