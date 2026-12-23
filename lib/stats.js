// Plain statistics on monthly returns, and the luck test.
import { bins, binWidth } from '../site/3d/luck.js'
const growthOf = r => r.reduce((g, x) => g * (1 + x), 1)
export const perYear = r => growthOf(r) ** (12 / r.length) - 1

export function worstDrop(r) {
  let level = 1, top = 1, worst = 0
  for (const x of r) { level *= 1 + x; top = Math.max(top, level); worst = Math.min(worst, level / top - 1) }
  return worst
}

export const lead = (r, market) => r.map((x, i) => Math.log1p(x) - Math.log1p(market[i]))

/** Every window of `years`: share of windows ahead of the market, and the worst lead per year. */
export function windows(leads, years) {
  const n = years * 12
  let sum = 0, count = 0, ahead = 0, worst = Infinity
  leads.forEach((x, i) => {
    sum += x
    if (i >= n) sum -= leads[i - n]
    if (i < n - 1) return
    count++; if (sum > 1e-12) ahead++
    worst = Math.min(worst, sum)
  })
  return { ahead: ahead / count, worst: Math.expm1(worst / years) }
}

/** A small seeded random generator (mulberry32), so every run gives the same answer. */
export function random(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}

/**
 * The luck test (White's reality check, scaled so that calm and wild strategies count alike).
 * `leads` holds each strategy's monthly log lead over the market. We shuffle history in blocks of
 * `block` months, thousands of times, in a world where no strategy has an edge, and note the BEST
 * result among all of them each time. `chance` is how often luck's best is at least as good.
 */
export function luckTest(leads, { rounds = 10_000, block = 12, seed = 20261223 } = {}) {
  const n = leads[0].length, count = Math.ceil(n / block), used = count * block
  if (n < 60) throw Error('The luck test needs at least 60 months.')
  const mean = leads.map(d => d.reduce((a, b) => a + b, 0) / n)
  // Sum of each block, wrapping round the end, with the average lead removed.
  const sums = leads.map((d, k) => {
    const out = new Float64Array(n)
    for (let s = 0; s < n; s++) for (let j = 0; j < block; j++) out[s] += d[(s + j) % n] - mean[k]
    return out
  })
  const next = random(seed), draws = leads.map(() => new Float64Array(rounds)), starts = new Int32Array(count)
  for (let b = 0; b < rounds; b++) {
    for (let j = 0; j < count; j++) starts[j] = Math.floor(next() * n)
    for (let k = 0; k < leads.length; k++) {
      let t = 0
      for (let j = 0; j < count; j++) t += sums[k][starts[j]]
      draws[k][b] = t / used
    }
  }
  const spread = draws.map(d => Math.sqrt(d.reduce((a, x) => a + x * x, 0) / rounds))
  const best = new Float64Array(rounds).fill(-Infinity)
  draws.forEach((d, k) => { for (let b = 0; b < rounds; b++) best[b] = Math.max(best[b], d[b] / spread[k]) })
  const list = leads.map((_, k) => {
    const score = mean[k] / spread[k]
    let all = 0, alone = 0
    for (let b = 0; b < rounds; b++) { if (best[b] >= score) all++; if (draws[k][b] / spread[k] >= score) alone++ }
    return { chance: (all + 1) / (rounds + 1), alone: (alone + 1) / (rounds + 1), spread: spread[k] * 12, score }
  })
  // For the marble machine: luck's best result in every replay, best first.
  return Object.assign(list, { best: best.sort().reverse() })
}

/** How many replays end in each bin of the machine. The first and last bin also hold everything beyond them. */
export function binsOf(best) {
  const out = Array(bins).fill(0)
  for (const x of best) out[Math.min(bins - 1, Math.max(0, Math.floor(x / binWidth)))]++
  return out
}
