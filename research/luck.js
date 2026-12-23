// The luck test for return per unit of risk. The one for return is in lib/stats.js.
import { random } from '../lib/stats.js'
const A = a => a.reduce((x, y) => x + y, 0) / a.length
export const sharpe = x => { const m = A(x); return m * 12 / Math.sqrt(x.reduce((s, v) => s + (v - m) ** 2, 0) / (x.length - 1) * 12) }
/** Luck test on Sharpe differences: `xs` and `mk` are monthly excess returns. Everything is recomputed in each shuffled history. */
export function sharpeTest(xs, mk, { rounds = 10_000, block = 12, seed = 20261224 } = {}) {
  const n = mk.length, count = Math.ceil(n / block), used = count * block, next = random(seed)
  const prep = d => { const a = new Float64Array(n), b = new Float64Array(n); for (let s = 0; s < n; s++) for (let j = 0; j < block; j++) { const v = d[(s + j) % n]; a[s] += v; b[s] += v * v } return [a, b] }
  const P = [mk, ...xs].map(prep), real = xs.map(x => sharpe(x) - sharpe(mk))
  const draws = xs.map(() => new Float64Array(rounds)), starts = new Int32Array(count)
  for (let b = 0; b < rounds; b++) {
    for (let j = 0; j < count; j++) starts[j] = Math.floor(next() * n)
    let base = 0
    P.forEach(([a, q], k) => {
      let s = 0, t = 0
      for (let j = 0; j < count; j++) { s += a[starts[j]]; t += q[starts[j]] }
      const m = s / used, sr = m * 12 / Math.sqrt((t / used - m * m) * used / (used - 1) * 12)
      if (!k) base = sr; else draws[k - 1][b] = sr - base - real[k - 1]
    })
  }
  const spread = draws.map(d => Math.sqrt(d.reduce((a, x) => a + x * x, 0) / rounds)), best = new Float64Array(rounds).fill(-Infinity)
  draws.forEach((d, k) => { for (let b = 0; b < rounds; b++) best[b] = Math.max(best[b], d[b] / spread[k]) })
  const critical = [...best].sort((a, b) => a - b)[Math.floor(0.95 * rounds)]
  return { critical, rules: real.map((r, k) => {
    let all = 0, alone = 0
    for (let b = 0; b < rounds; b++) { if (best[b] >= r / spread[k]) all++; if (draws[k][b] >= r) alone++ }
    return { chance: (all + 1) / (rounds + 1), alone: (alone + 1) / (rounds + 1), spread: spread[k], diff: r }
  }) }
}
/** Critical value of the site's own test: the 95th percentile of luck's best scaled score, from the same draws. */
export function criticalOf(leads, { rounds = 10_000, block = 12, seed = 20261223 } = {}) {
  const n = leads[0].length, count = Math.ceil(n / block), next = random(seed)
  const sums = leads.map(d => { const m = A(d), o = new Float64Array(n); for (let s = 0; s < n; s++) for (let j = 0; j < block; j++) o[s] += d[(s + j) % n] - m; return o })
  const draws = leads.map(() => new Float64Array(rounds)), st = new Int32Array(count)
  for (let b = 0; b < rounds; b++) { for (let j = 0; j < count; j++) st[j] = Math.floor(next() * n); sums.forEach((s, k) => { let t = 0; for (let j = 0; j < count; j++) t += s[st[j]]; draws[k][b] = t }) }
  const best = new Float64Array(rounds).fill(-Infinity)
  draws.forEach(d => { const s = Math.sqrt(d.reduce((a, x) => a + x * x, 0) / rounds); for (let b = 0; b < rounds; b++) best[b] = Math.max(best[b], d[b] / s) })
  return [...best].sort((a, b) => a - b)[Math.floor(0.95 * rounds)]
}
