// How often does the check for your own strategy pass results that, by construction, have no edge?
// It should be 5% or less. "Hidden loss" shows the known weak spot: small wins with a rare big loss.
import { judge, summarise } from '../site/parts/check-logic.js'
import { random } from '../lib/stats.js'

const next = random(11), normal = () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next())
const kinds = {
  'even swings': normal,
  'wild swings': () => normal() / Math.sqrt((normal() ** 2 + normal() ** 2 + normal() ** 2 + normal() ** 2) / 4),
  'one win in three': () => next() < 1 / 3 ? 2 : -1,
  'hidden loss': () => next() < 0.95 ? 1 : -19
}
const worlds = Number(process.argv[2] ?? 400)
// Hidden loss is worst where one big loss is still a pass, so it is measured at more sizes. A second word runs only that kind.
const sizes = name => name === 'hidden loss' ? [36, 80, 85, 90, 100, 120, 200, 400] : [36, 100, 400], times = name => name === 'hidden loss' ? [1, 20, 100] : [1, 20]
for (const [name, draw] of Object.entries(kinds)) if (!process.argv[3] || name.startsWith(process.argv[3])) for (const n of sizes(name)) for (const tries of times(name)) {
  const count = tries === 1 ? worlds * 5 : worlds
  let passed = 0
  for (let w = 0; w < count; w++) for (let k = 0; k < tries; k++) {
    const s = summarise(Array.from({ length: n }, draw))
    if (s.swing > 0 && judge({ ...s, tries }).chance <= 0.05) { passed++; break }
  }
  console.log(`${name}, ${n} results, ${tries} ${tries === 1 ? 'try' : 'tries'}: ${(100 * passed / count).toFixed(1)}% passed`)
}
