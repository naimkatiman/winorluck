// Tests the 24 rules in rules.md. Reuses the site's own parser, trend code and luck test.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { loadReturns, parseTable, unzip, files } from '../lib/french.js'
import { source } from '../lib/source.js'
import { ideas as ideaList, costIn, inMarket, mixes, run as siteRun, costs as siteCosts } from '../lib/strategies.js'
export const LOAN = 0.01 / 12, BAND = 0.10
export const plans = {
  real: siteCosts.real,
  fund: [[0, 0.01], [197505, 0.006], [199101, 0.0025], [200001, 0.0005]]
}
const cache = new URL('../.cache/', import.meta.url)
async function treasuryYields() {
  const path = new URL('DGS10.csv', cache)
  try { return await readFile(path, 'utf8') } catch {}
  const response = await fetch('https://fred.stlouisfed.org/graph/fredgraph.csv?id=DGS10', { signal: AbortSignal.timeout(45_000) })
  if (!response.ok) throw Error(`Treasury yields: HTTP ${response.status}`)
  const text = await response.text()
  await mkdir(cache, { recursive: true }); await writeFile(path, text)
  return text
}
export const next = m => (m % 100 === 12 ? m + 89 : m + 1)

function dailyMarket(zip) {
  const out = []
  for (const l of unzip(zip).split(/\r?\n/)) {
    if (!/^\s*\d{8}\s*,/.test(l)) continue
    const c = l.split(',').map(Number)
    if (c[1] <= -99 || c[4] <= -99) throw Error('missing day ' + l)
    out.push({ day: c[0], month: Math.floor(c[0] / 100), x: c[1] / 100, rf: c[4] / 100 })
  }
  return out
}
const yields = text => text.trim().split(/\r?\n/).slice(1).map(l => l.split(','))
  .filter(c => c[1] !== '' && c[1] !== '.' && Number.isFinite(+c[1])).map(c => ({ month: +(c[0].slice(0, 4) + c[0].slice(5, 7)), day: +c[0].replaceAll('-', ''), y: +c[1] / 100 }))
/** Return on a 10-year par bond bought at yield y0 and priced dt years later at y1. */
export function bondReturn(y0, y1, dt) {
  const n = 2 * (10 - dt), v = (1 + y1 / 2) ** -n
  return y0 * dt + (y0 / y1 * (1 - v) + v) - 1
}
const rms = a => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length * 252)

export async function load() {
  const data = await loadReturns(source(true))
  const table = parseTable(unzip(await source(true)(files.market.file)), files.market)
  const long = { months: [], market: [], cash: [] }
  for (const [m, r] of table) if (m <= data.months.at(-1)) { long.months.push(m); long.market.push(r.excess + r.cash); long.cash.push(r.cash) }
  // Month-end signals, keyed by the month that has just closed.
  const days = dailyMarket(await source(true)('F-F_Research_Data_Factors_daily')), sig = new Map(), x = [], idx = []
  let level = 1
  const vols = []
  days.forEach((d, i) => {
    x.push(d.x); level *= 1 + d.x + d.rf; idx.push(level)
    if (i + 1 < days.length && days[i + 1].month === d.month) return
    const s = { vol21: rms(x.slice(-21)), vol126: x.length >= 126 ? rms(x.slice(-126)) : NaN }
    vols.push(s.vol21)
    if (vols.length >= 60) { const w = vols.slice(-120).sort((a, b) => a - b); const p = 0.8 * (w.length - 1), lo = Math.floor(p); s.p80 = w[lo] + (p - lo) * ((w[lo + 1] ?? w[lo]) - w[lo]) }
    if (idx.length >= 200) s.up200 = level > idx.slice(-200).reduce((a, b) => a + b, 0) / 200
    sig.set(d.month, s)
  })
  // trends from monthly data
  const L = [1], C = [1]
  long.market.forEach((r, i) => { L.push(L[i] * (1 + r)); C.push(C[i] * (1 + long.cash[i])) })
  long.months.forEach((m, i) => {
    const s = sig.get(m), e = i + 1
    if (e >= 9) s.t10 = L[e] > L.slice(e - 9, e + 1).reduce((a, b) => a + b, 0) / 10
    if (e >= 12) s.t12 = L[e] / L[e - 12] > C[e] / C[e - 12]
  })
  // bond
  const ys = yields(await treasuryYields()), bond = new Map(), ends = new Map(), bd = []
  ys.forEach((q, i) => { ends.set(q.month, q.y); if (i) bd.push({ month: q.month, r: bondReturn(ys[i - 1].y, q.y, 1 / 252) }) })
  const em = [...ends]
  let B = [1]
  for (let i = 1; i < em.length; i++) {
    if (em[i][0] !== next(em[i - 1][0])) throw Error('yield month gap')
    const r = bondReturn(em[i - 1][1], em[i][1], 1 / 12); bond.set(em[i][0], r); B.push(B.at(-1) * (1 + r))
    const s = sig.get(em[i][0]); if (!s) continue
    if (B.length >= 10) s.b10 = B.at(-1) > B.slice(-10).reduce((a, b) => a + b, 0) / 10
  }
  { let k = 0; const buf = []; for (const [m] of em) { while (k < bd.length && bd[k].month <= m) buf.push(bd[k++].r); const s = sig.get(m); if (s && buf.length >= 126) s.bvol = rms(buf.slice(-126)) } }
  return { data, long, sig, bond }
}

const cap = (v, m) => Math.min(m, 0.15 / v)
const M = w => ({ market: w }), F = w => ({ four: w })
const reg = s => s.vol21 > s.p80 ? 'storm' : s.up200 ? 'calm' : 'chop'
export const regimeOf = reg
export const rules = [
  ['VT21', s => M(cap(s.vol21, 1))], ['VT126', s => M(cap(s.vol126, 1))],
  ['VT21L', s => M(cap(s.vol21, 1.5))], ['VT126L', s => M(cap(s.vol126, 1.5))],
  ['VARL', s => M(Math.min(1.5, (0.15 / s.vol21) ** 2))],
  ['T10', s => M(s.t10 ? 1 : 0)], ['T12', s => M(s.t12 ? 1 : 0)], ['T10L', s => M(s.t10 ? 1.5 : 1)],
  ['T10+VT21', s => M(s.t10 ? cap(s.vol21, 1) : 0)], ['T10+VT21L', s => M(s.t10 ? cap(s.vol21, 1.5) : 0)],
  ['T12+VT126L', s => M(s.t12 ? cap(s.vol126, 1.5) : 0)],
  ['HALF', s => M(s.t10 ? 1 : 0.5)], ['THIRDS', s => M((1 + s.t10 + s.t12) / 3)],
  ['FOUR+VT126', s => F(cap(s.vol126, 1))], ['FOUR+VT126L', s => F(cap(s.vol126, 1.5))],
  ['FOUR+T10+VT21L', s => F(s.t10 ? cap(s.vol21, 1.5) : 0)], ['CALM1.5', () => ({ calm: 1.5 })],
  ['REG', s => M({ calm: 1, chop: 0.5, storm: 0 }[reg(s)])], ['REGL', s => M({ calm: 1.5, chop: 1, storm: 0.5 }[reg(s)])],
  ['REGSLEEVE', s => ({ calm: { rising: 1 }, chop: { calm: 1 }, storm: {} })[reg(s)]],
  ['60/40', () => ({ market: 0.6, bond: 0.4 })], ['90/60', () => ({ market: 0.9, bond: 0.6 })],
  ['PARITY1.5', s => { const a = 1 / s.vol126, b = 1 / s.bvol; return { market: 1.5 * a / (a + b), bond: 1.5 * b / (a + b) } }],
  ['90/60T', s => ({ market: s.t10 ? 0.9 : 0, bond: s.b10 ? 0.6 : 0 })]
].map(([id, want]) => ({ id, want }))
export const marketOnly = r => !/FOUR|CALM1|SLEEVE/.test(r.id)
export const oldOk = r => marketOnly(r) && !/60|PARITY/.test(r.id)

/** Monthly returns after costs. `ret(asset, i)` gives gross asset returns; turnover cost of ideas is inside. */
export function simulate(rule, months, cash, ret, sig, plan, first) {
  let held = null, traded = 0
  const out = [], expo = []
  months.forEach((m, i) => {
    const prev = m % 100 === 1 ? m - 89 : m - 1, s = sig.get(prev), want = rule.want(s), cost = costIn(plan, m)
    for (const v of Object.values(want)) if (!(v >= 0)) throw Error(`${rule.id}: no signal in ${m}`)
    let fee = 0
    if (!held) held = { ...want }
    else {
      const keys = [...new Set([...Object.keys(held), ...Object.keys(want)])]
      const far = keys.some(k => { const a = held[k] ?? 0, b = want[k] ?? 0; return Math.abs(a - b) > BAND || (a > 0) !== (b > 0) })
      if (far) { const t = keys.reduce((q, k) => q + Math.abs((held[k] ?? 0) - (want[k] ?? 0)), 0); fee = t * cost; traded += t; held = { ...want } }
    }
    let w = 0, r = 0
    const rs = {}
    for (const [k, v] of Object.entries(held)) { rs[k] = ret(k, i, cost); w += v; r += v * rs[k] }
    r += (1 - w) * cash[i] - Math.max(0, w - 1) * LOAN - fee
    out.push(r); expo.push(w)
    for (const k of Object.keys(held)) held[k] = held[k] * (1 + rs[k]) / (1 + r)
  })
  return { r: out, exposure: expo.reduce((a, b) => a + b, 0) / expo.length, traded: traded / months.length * 12 }
}
export function runAll({ data, sig, bond }, plan) {
  const turn = Object.fromEntries(ideaList.map(x => [x.id, x.turnover]))
  const ret = (k, i, cost) => {
    if (k === 'market') return data.market[i]
    if (k === 'bond') { const b = bond.get(data.months[i]); if (b === undefined) throw Error('no bond'); return b }
    const one = id => data.ideas[id][i] - 2 * turn[id] * cost
    return k === 'four' ? (one('rising') + one('cheap') + one('profitable') + one('calm')) / 4 : one(k)
  }
  return rules.map(rule => ({ id: rule.id, ...simulate(rule, data.months, data.cash, ret, sig, plan) }))
}
export const siteMixes = data => [false, true].flatMap(exit => mixes.map(m => ({ id: m.map(x => x.letter).join('') + (exit ? '-x' : ''), r: siteRun(data, m, exit, siteCosts.real) })))
export { inMarket }
