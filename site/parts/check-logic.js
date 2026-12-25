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
 */
export function judge({ mean, swing, n, tries, df = n - 1 }) {
  const error = swing / Math.sqrt(n), score = mean / error, alone = tail(score, df)
  const luckScore = solve(t => bestOf(tail(t, df), tries) - 0.5, -20, 1e4)
  // The point where this same result would pass, if it carried on for longer.
  const long = 1e7, chanceAt = m => bestOf(tail(mean / swing * Math.sqrt(m), Math.max(1, df * m / n)), tries)
  return {
    score, df, alone, chance: bestOf(alone, tries), luckBest: luckScore * error,
    needed: mean > 0 && chanceAt(long) <= pass ? solve(m => chanceAt(m) - pass, 2, long) : Infinity,
    verdict: mean <= 0 ? 'behind' : bestOf(alone, tries) <= pass ? 'pass' : 'luck'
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

const number = text => {
  const t = text.replace(/[−–]/g, '-').replace(/[\s$€£%]/g, '').replace(/,(?=\d{3}(\D|$))/g, '').replace(/^\((.*)\)$/, '-$1')
  return /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t) ? Number(t) : null
}

/** Reads pasted text. Trades: the last number on each line. Months: the last two, your return and the market's. */
export function readPaste(text, kind) {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean), rows = []
  let skipped = 0
  lines.forEach((line, i) => {
    const cells = (/[\t;]/.test(line) ? line.split(/[\t;]/) : kind === 'trades' ? [line] : line.split(/\s*,\s*|\s+/)).map(number)
    const want = kind === 'trades' ? 1 : 2, last = cells.slice(-want)
    if (last.length === want && last.every(x => x !== null)) rows.push(last)
    else if (i || rows.length) skipped++ // a first line without numbers is a heading
  })
  const least = kind === 'trades' ? 20 : 24, noun = kind === 'trades' ? 'trades' : 'months'
  if (rows.length < least) return { error: `We could read ${rows.length} ${noun}. This needs at least ${least}, and more is better.` }
  if (kind === 'trades') {
    const s = summarise(rows.map(r => r[0]))
    return s.swing > 0 ? { ...s, skipped, wins: rows.filter(r => r[0] > 0).length / rows.length * 100 } : { error: 'Every trade has the same result, so there is nothing to test.' }
  }
  const flat = rows.flat().map(Math.abs).sort((a, b) => a - b), fractions = flat.at(-1) <= 1 && flat[flat.length >> 1] < 0.1
  const unit = fractions ? 1 : 100
  if (rows.flat().some(x => x / unit <= -1)) return { error: 'A month shows a loss of 100% or more. Paste monthly returns, not prices or balances.' }
  if (flat[flat.length >> 1] / unit > 0.5) return { error: 'These look like prices or balances. Paste monthly returns in percent.' }
  const s = summarise(rows.map(([mine, market]) => (Math.log1p(mine / unit) - Math.log1p(market / unit)) * 100))
  return s.swing > 1e-9 ? { ...s, skipped, fractions } : { error: 'Your returns are the same as the market’s, so there is nothing to test.' }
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
  for (const [name, rule] of Object.entries(forms[kind])) state[name] = clean(q.get(name), rule)
  if (kind === 'trades') state.count = Math.round(state.count)
  // A link made from pasted trades holds their average and swing.
  if (kind === 'trades' && q.has('average') && q.has('spread')) { state.average = clean(q.get('average'), [0, -1e9, 1e9]); state.spread = clean(q.get('spread'), [1, 1e-9, 1e9]) }
  if (state.average !== undefined && q.has('wins')) state.wins = clean(q.get('wins'), [50, 0, 100])
  if (q.has('df')) state.df = clean(q.get('df'), [30, 1, 1e6])
  return state
}
const short = x => String(Number(Number(x).toPrecision(5)))
export function writeCheck(s) {
  const pasted = s.average !== undefined, names = pasted ? ['count', 'average', 'spread', 'wins'] : Object.keys(forms[s.kind])
  return '?' + new URLSearchParams({ type: s.kind, ...Object.fromEntries(names.map(n => [n, short(s[n])])), tries: s.tries, ...(s.df && { df: short(s.df) }) })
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
  return judge({ mean: w * s.win - (1 - w) * s.loss, swing: Math.sqrt(w * (1 - w)) * (s.win + s.loss), n: s.count, tries: s.tries })
}

export const percent = p => p > 0.99 ? 'more than 99%' : p < 0.01 ? 'less than 1%' : `${Math.round(p * 100)}%`
const many = x => x.toLocaleString('en-US', { maximumFractionDigits: 0 })
const plain = x => minus(Math.abs(x) >= 100 ? many(x) : Number(x.toPrecision(2)).toString())
const span = s => s.kind === 'trades' ? `${many(s.count)} trades` : `${plain(s.years)} years`

export function needed(s, r) {
  if (!Number.isFinite(r.needed)) return ['No length', 'It has to be ahead first']
  if (r.verdict === 'pass') return ['Done', `${span(s)} is enough at this pace`]
  if (s.kind === 'trades') return [`${many(Math.ceil(r.needed / 10) * 10)} trades`, `You have ${many(s.count)}`]
  const years = r.needed / 12
  return [years > 1000 ? '1,000+ years' : `${Math.ceil(years)} years`, `You have ${plain(s.years)}`]
}

export function checkVerdictHTML(s, r) {
  const goal = s.kind === 'trades' ? 'makes money' : 'beats the market', ideas = s.tries === 1 ? 'one idea that has no edge' : `${many(s.tries)} ideas that have no edge`
  const line = s.tries === 1 ? `Test ${ideas} over ${span(s)}, and it still looks at least this good ${percent(r.chance)} of the time.` : `Test ${ideas} over ${span(s)}, and the best of them still looks at least this good ${percent(r.chance)} of the time.`
  const [title, text] = {
    behind: [s.kind === 'trades' ? 'It lost money, so there is no edge to test.' : 'It trailed the market, so there is no edge to test.', 'Change the numbers above to see what a real edge would need to look like.'],
    luck: ['This could be luck.', `${line} That is too often to call it skill.`],
    pass: ['This is hard to explain by luck.', `${line} That doesn’t prove it ${goal}. Check the list below for what this test can’t see.`]
  }[r.verdict]
  // Systems that hide a rare big loss fool every test of this kind. See `npm run calibrate:check`.
  const hidden = s.kind === 'trades' && r.verdict !== 'behind' && s.wins >= 85 ? '<p class="warn"><b>Careful: it wins almost every time.</b> Many small wins with a rare big loss can fool this test, because the big loss may not have come yet. Grid and martingale systems look like this.</p>' : ''
  return `<h2>${title}</h2><p>${text}</p>${hidden}`
}

export function checkFiguresHTML(s, r) {
  const row = (name, main, note) => `<div><dt>${name}</dt><dd><b>${main}</b><span>${note}</span></dd></div>`, [length, have] = needed(s, r)
  const cash = s.kind === 'trades', best = s.tries === 1 ? 0 : r.luckBest * (cash ? 1 : 12) // one try with no edge averages nothing
  return row('Luck does this well', r.chance > 0.99 ? '99%+' : r.chance < 0.01 ? 'Under 1%' : percent(r.chance), 'To pass: 5% or less')
    + row('With a single try', r.alone > 0.99 ? '99%+' : r.alone < 0.01 ? 'Under 1%' : percent(r.alone), `You said ${many(s.tries)}`)
    + row('Luck’s usual best', `${best > 0 ? '+' : ''}${plain(best)}`, cash ? 'Average a trade, with no edge' : 'Points a year, with no edge')
    + row('To rule out luck', length, have)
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
