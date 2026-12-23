// Where every marble goes. No drawing here, so that tests can check it.
// 250 marbles stand for the 10,000 replays of the luck test, 40 each. A marble's place is how good luck's best result looked.
import { random } from './random.js'

export const marbles = 250, bins = 16, binWidth = 0.25

/** Shares `total` between the parts as evenly as whole numbers allow. */
export function shares(parts, total) {
  const sum = parts.reduce((a, b) => a + b, 0), exact = parts.map(x => x / sum * total), out = exact.map(Math.floor)
  const order = exact.map((x, i) => [x - out[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1])
  for (let left = total - out.reduce((a, b) => a + b, 0), i = 0; left > 0; left--, i++) out[order[i][1]]++
  return out
}

/**
 * One entry per marble, in falling order: its bin, and whether luck did at least as well as the strategy.
 * The number past the flag is always the strategy's published chance, to the nearest marble.
 */
export function plan(luck, score, chance, seed = 7) {
  const next = random(seed), perBin = shares(luck, marbles), flagBin = Math.min(bins - 1, Math.max(0, Math.floor(score / binWidth)))
  const beat = Math.min(marbles, Math.round(chance * marbles)), list = []
  let beyond = perBin.slice(flagBin + 1).reduce((a, b) => a + b, 0)
  // Rounding can put one marble too many or too few beyond the flag's own bin.
  for (let i = bins - 1; beyond > beat && i > flagBin; i--) while (perBin[i] && beyond > beat) { perBin[i]--; perBin[flagBin]++; beyond-- }
  for (let j = flagBin - 1; beat - beyond > perBin[flagBin] && j >= 0; j--) while (perBin[j] && beat - beyond > perBin[flagBin]) { perBin[j]--; perBin[flagBin]++ }
  perBin.forEach((count, bin) => { for (let i = 0; i < count; i++) list.push({ bin, beat: bin > flagBin || (bin === flagBin && i < beat - beyond) }) })
  for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [list[i], list[j]] = [list[j], list[i]] }
  return { list, flagBin, beat, flag: Math.min(bins, Math.max(0, score / binWidth)) }
}
