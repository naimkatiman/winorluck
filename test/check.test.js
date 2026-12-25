import assert from 'node:assert/strict'
import { test as check } from 'node:test'
import * as luck from '../site/parts/check-logic.js'
import { luckTest, random } from '../lib/stats.js'

const near = (a, b, d = 1e-4) => assert.ok(Math.abs(a - b) < d, `${a} is not ${b}`)

check('Student’s t matches printed tables', () => {
  near(luck.tail(1.812, 10), 0.05); near(luck.tail(2.764, 10), 0.01); near(luck.tail(6.314, 1), 0.05)
  near(luck.tail(1.6449, 1e7), 0.05); near(luck.tail(0, 7), 0.5); near(luck.tail(-1.812, 10), 0.95)
})

check('more tries make luck more likely', () => {
  near(luck.bestOf(0.05, 1), 0.05, 1e-12); near(luck.bestOf(0.05, 20), 1 - 0.95 ** 20, 1e-12)
  const at = tries => luck.test({ ...luck.readCheck(''), tries }).chance
  assert.ok(at(1) < at(20) && at(20) < at(1000))
})

check('one try with no edge averages nothing', () => {
  const s = luck.readCheck('?tries=1')
  assert.match(luck.checkFiguresHTML(s, luck.test(s)), /usual best<\/dt><dd><b>0<\/b>/)
})

check('the length needed is the length that passes', () => {
  const s = luck.readCheck(''), r = luck.test(s)
  near(luck.test({ ...s, years: r.needed / 12 }).chance, 0.05)
  assert.equal(luck.test({ ...s, years: Math.ceil(r.needed / 12) }).verdict, 'pass')
  assert.equal(luck.test({ ...s, lead: -1 }).verdict, 'behind')
  assert.equal(luck.test({ ...s, lead: 0 }).needed, Infinity)
})

check('it agrees with the luck test used for the 30 strategies', () => {
  const next = random(5)
  for (const edge of [0, 0.002, 0.004]) {
    const list = Array.from({ length: 480 }, () => (next() + next() + next() - 1.5) / 15 + edge)
    near(luck.judge({ ...luck.summarise(list), tries: 1 }).chance, luckTest([list])[0].alone, 0.06)
  }
})

check('results that move together count as less evidence', () => {
  const next = random(9), steady = [], linked = []
  let last = 0
  for (let i = 0; i < 400; i++) { const x = next() - 0.5; steady.push(x); last = 0.6 * last + x; linked.push(last) }
  const plain = l => { const m = l.reduce((a, b) => a + b, 0) / l.length; return Math.sqrt(l.reduce((a, x) => a + (x - m) ** 2, 0) / (l.length - 1)) }
  assert.ok(luck.summarise(linked).swing > plain(linked) * 1.4)
  assert.ok(luck.summarise(steady).swing < plain(steady) * 1.25)
})

check('reads pasted trades and months', () => {
  const trades = luck.readPaste('Profit\n' + '1,250.50\n-$300\n(45.5)\n−12\n'.repeat(5) + 'n/a\n', 'trades')
  assert.equal(trades.n, 20); near(trades.mean, (1250.5 - 300 - 45.5 - 12) / 4, 1e-9); assert.equal(trades.skipped, 1); assert.equal(trades.wins, 25)
  const mt5 = luck.readPaste('2026.01.05 10:00\tXAUUSD\tbuy\t1 250.50\n2026.01.06 10:00\tXAUUSD\tsell\t-20.00\n'.repeat(10), 'trades')
  near(mt5.mean, 615.25, 1e-9)
  const rows = Array.from({ length: 24 }, (_, i) => [i % 3 + 0.5, i % 2])
  const months = luck.readPaste('Month,Mine,Market\n' + rows.map(([a, b], i) => `2025-${i},${a}%,${b}%`).join('\n'), 'stocks')
  const fractions = luck.readPaste(rows.map(([a, b]) => `${a / 100} ${b / 100}`).join('\n'), 'stocks')
  assert.equal(months.n, 24); assert.ok(!months.fractions && fractions.fractions); near(months.mean, fractions.mean, 1e-9)
})

check('refuses what it can’t test', () => {
  assert.match(luck.readPaste('1\n2\n3', 'trades').error, /at least 20/)
  assert.match(luck.readPaste('5\n'.repeat(30), 'trades').error, /same result/)
  assert.match(luck.readPaste('10250 4800\n10310 4822\n'.repeat(20), 'stocks').error, /prices or balances/)
  assert.match(luck.readPaste('1.2 1.2\n-3 -3\n'.repeat(20), 'stocks').error, /same as the market/)
})

check('links keep the result, and bad links are safe', () => {
  const list = Array.from({ length: 60 }, (_, i) => (i * 7 % 11) - 4)
  for (const s of [luck.readCheck(''), luck.readCheck('?type=trades&wins=61&count=240'), luck.fromPaste('trades', { ...luck.summarise(list), wins: 60 }, 8), luck.fromPaste('stocks', luck.summarise(list), 8)]) {
    const again = luck.readCheck(luck.writeCheck(s))
    near(luck.test(again).chance, luck.test(s).chance, 1e-3); assert.equal(luck.writeCheck(again), luck.writeCheck(s))
  }
  const odd = ['?type=<b>&lead=abc&years=-4&swing=0&tries=1e99', '?type=trades&count=1&wins=100&win=0&loss=0&tries=0', '?type=trades&average=5&spread=0&df=0&wins=x', '?lead=200&years=200&swing=0.1&tries=1', '?lead=-100&years=200&swing=0.1&tries=100000', '?type=trades&count=1000000&wins=51&tries=100000', '?lead=0.01&years=1&swing=300']
  for (const q of odd) {
    const s = luck.readCheck(q), r = luck.test(s), html = luck.checkVerdictHTML(s, r) + luck.checkFiguresHTML(s, r) + luck.checkChartHTML(s, r)
    assert.doesNotMatch(html, /NaN|undefined|null|Infinity|<b>&/, q)
  }
})

check('warns about systems that win almost every time', () => {
  const html = q => { const s = luck.readCheck(q); return luck.checkVerdictHTML(s, luck.test(s)) }
  assert.match(html('?type=trades&count=300&wins=95&win=1&loss=10&tries=1'), /martingale/)
  assert.doesNotMatch(html('?type=trades&count=300&wins=55&win=1&loss=1&tries=1'), /martingale/)
})
