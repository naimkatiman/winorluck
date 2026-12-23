// How often does the luck test call a winner when, by construction, there is none? It should be about 5%.
// Makes thousands of made-up histories with the real strategies' swings and links but no edge.
import { source } from '../lib/source.js'
import { loadReturns } from '../lib/french.js'
import { costs, mixes, run } from '../lib/strategies.js'
import { lead, luckTest, random } from '../lib/stats.js'

const worlds = Number(process.argv[2] ?? 500), extra = Number(process.argv[3] ?? 0)
const data = await loadReturns(source(true))
const leads = [false, true].flatMap(exit => mixes.map(m => lead(run(data, m, exit, costs.real), data.market)))
const n = data.months.length
const flat = leads.map(d => { const a = d.reduce((x, y) => x + y, 0) / n; return d.map(x => x - a) })
const next = random(7)

for (const [years, months] of [['1963 to now', n], ['1994 to now', 394]]) {
  for (const block of [1, 6, 24]) {
    let wrong = 0, found = 0
    for (let w = 0; w < worlds; w++) {
      const pick = []
      while (pick.length < months) { const s = Math.floor(next() * n); for (let j = 0; j < block && pick.length < months; j++) pick.push((s + j) % n) }
      const world = flat.map(d => pick.map(i => d[i]))
      if (luckTest(world, { rounds: 999, seed: w + 1 }).some(t => t.chance <= 0.05)) wrong++
      if (extra) {
        // Give strategy 7 (rising + cheap + profitable) a true edge of `extra` percent a year.
        world[6] = world[6].map(x => x + extra / 1200)
        if (luckTest(world, { rounds: 999, seed: w + 1 })[6].chance <= 0.05) found++
      }
    }
    console.log(`${years}, history cut in ${block}-month pieces: false winner in ${(100 * wrong / worlds).toFixed(1)}% of worlds` + (extra ? `; a real ${extra}% edge found in ${(100 * found / worlds).toFixed(0)}%` : ''))
  }
}
