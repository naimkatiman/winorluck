import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { random } from '../site/3d/random.js'
import { coins, deal, likeness, far, luckLine, outcome, reach, rounds, steps, turning, usable } from '../site/parts/guess-logic.js'

const results = JSON.parse(await readFile(new URL('../data/results.json', import.meta.url), 'utf8'))
const square = line => steps(line).reduce((a, x) => a + x * x, 0)
const games = Array.from({ length: 1500 }, (_, i) => deal(results, i + 1))

test('a luck line has the points, rounding and step sizes of the real one, and no advantage', () => {
  const next = random(5)
  for (const s of results.strategies) {
    const line = s.costs.real.line, luck = luckLine(line, next)
    assert.equal(luck.length, line.length); assert.equal(luck[0], 0); assert.equal(line[0], 0)
    assert.ok(luck.every(x => Math.abs(x * 100 - Math.round(x * 100)) < 1e-9))
    assert.deepEqual(steps(luck).map(Math.abs), steps(line).map(Math.abs)); assert.equal(square(luck), square(line))
  }
  const line = results.strategies[0].costs.real.line, ends = Array.from({ length: 4000 }, () => reach(luckLine(line, next)))
  const mean = ends.reduce((a, x) => a + x, 0) / ends.length, wide = ends.reduce((a, x) => a + x * x, 0) / ends.length
  assert.ok(Math.abs(mean) < 0.05, `drift ${mean}`); assert.ok(Math.abs(wide - 1) < 0.08, `spread ${wide}`)
  assert.ok(Math.abs(ends.filter(x => Math.abs(x) > far).length / ends.length - 1 / 7) < 0.03)
})

test('a game has five different real strategies that could pass for luck, taken unchanged from the results', () => {
  assert.ok(usable(results).length >= 12)
  for (const game of games) {
    assert.equal(game.length, rounds); assert.equal(new Set(game.map(r => r.id)).size, rounds)
    for (const r of game) {
      const s = results.strategies.find(x => x.id === r.id)
      assert.deepEqual(r.lines[r.real], s.costs.real.line); assert.notDeepEqual(r.lines[1 - r.real], s.costs.real.line)
      assert.ok(Math.abs(reach(r.lines[r.real])) <= far && Math.abs(turning(r.lines[r.real])) <= 1.3)
    }
    const up = game.filter(r => r.lines[r.real].at(-1) > 0).length
    assert.ok(up === 2 || up === 3)
  }
  assert.deepEqual(deal(results, 9), deal(results, 9)); assert.notDeepEqual(deal(results, 9), deal(results, 10))
})

test('no simple rule finds the real line', () => {
  const sum = list => list.reduce((a, x) => a + x, 0), rules = {
    'left': (l, i) => -i,
    'ends higher': l => l.at(-1), 'ends further from the market': l => Math.abs(l.at(-1)),
    'wider': l => Math.max(...l) - Math.min(...l), 'more time ahead': l => l.filter(x => x > 0).length,
    'more turns': l => steps(l).filter((x, i, s) => i && x * s[i - 1] < 0).length,
    'higher after ten years': l => l[20], 'better last ten years': l => l.at(-1) - l.at(-21),
    'higher peak': l => Math.max(...l), 'deeper low': l => -Math.min(...l), 'later peak': l => l.indexOf(Math.max(...l)),
    'straighter': l => -sum(l.map((x, i) => (x - l.at(-1) * i / (l.length - 1)) ** 2))
  }
  const rate = {}
  for (const [name, f] of Object.entries(rules)) {
    let right = 0, all = 0
    for (const r of games.flat()) { const a = f(r.lines[0], 0), b = f(r.lines[1], 1); all++; right += a === b ? 0.5 : (a > b ? 0 : 1) === r.real }
    rate[name] = right / all
  }
  if (process.env.SHOW) console.log(rate)
  // Real lines turn a little less often than coins and stay a little closer to their trend. Nobody can count that by eye,
  // and even the best of these rules, used without a mistake, gets about 3 of 5: the same as a coin's usual 2 or 3.
  for (const [name, x] of Object.entries(rate)) assert.ok(x > 1 / 3 && x < 2 / 3, `${name}: ${x}`)
  for (const name of ['left', 'ends higher', 'ends further from the market', 'more time ahead', 'higher peak']) assert.ok(Math.abs(rate[name] - 0.5) < 0.05, `${name}: ${rate[name]}`)
})

test('the strategies in one game look different where the results allow it', () => {
  const alike = games.map(g => Math.max(...g.flatMap((a, i) => g.slice(i + 1).map(b => likeness(a.lines[a.real], b.lines[b.real])))))
  if (process.env.SHOW) console.log(alike.filter(x => x > 0.95).length / alike.length, alike.filter(x => x > 0.8).length / alike.length)
  assert.ok(alike.filter(x => x > 0.95).length < alike.length * 0.05)
})

test('the result compares the score with coins, and only says what the numbers allow', () => {
  assert.deepEqual(coins, [1, 5, 10, 10, 5, 1]); assert.equal(coins.reduce((a, b) => a + b), 32)
  assert.ok((coins[2] + coins[3]) / 32 > 0.6); assert.ok(Math.abs((coins[4] + coins[5]) / 32 - 0.2) < 0.02)
  for (let k = 0; k <= rounds; k++) { const o = outcome(k); assert.equal(o.title, `${k} of 5`); assert.ok(o.share.includes(o.note)); assert.doesNotMatch(o.share, /undefined|—/) }
})
