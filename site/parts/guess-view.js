// The game's flat charts and words. Used by the build and by the browser.
import { steps, usable } from './guess-logic.js'

/** One line of a round as a flat chart: white above the market, blue below it. Both lines of a round share one scale. */
export function chart(lines, i) {
  const all = lines.flat(), low = Math.min(...all) - 0.06, high = Math.max(...all) + 0.06, line = lines[i]
  const y = v => ((high - v) / (high - low) * 100).toFixed(1), path = 'M' + line.map((v, k) => `${(k / (line.length - 1) * 100).toFixed(1)} ${y(v)}`).join('L')
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><clipPath id="ahead-${i}"><rect width="100" height="${y(0)}"/></clipPath><path d="${path}L100 100L0 100Z" class="deep"/><path d="${path}L100 100L0 100Z" class="hill" clip-path="url(#ahead-${i})"/><line x1="0" x2="100" y1="${y(0)}" y2="${y(0)}"/><path d="${path}" class="crest"/></svg>`
}
const times = v => { const x = 2 ** v; return `${x >= 1 ? x.toFixed(1) : x.toFixed(2)} times` }
/** The same line in words, for people who can't see it. */
export const inWords = line => `ends at ${times(line.at(-1))} the market’s money. Lowest: ${times(Math.min(...line))}. Highest: ${times(Math.max(...line))}.`

export const fairness = results => {
  const all = results.strategies.length, out = all - usable(results).length, n = steps(results.strategies[0].costs.real.line).length
  return `Each line shows a strategy’s money, after trading costs, compared with the market’s. At the brass line they are equal. For the fake, we take the real line’s ${n} steps of up to half a year and toss a coin for each: up or down. ${out ? `We leave out ${out} of the ${all} strategies, because their lines would give them away.` : ''}`
}
