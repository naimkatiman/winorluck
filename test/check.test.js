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

check('typed trades use the exact odds when those are worse', () => {
  const choose = (n, k) => { let c = 1; for (let i = 0; i < k; i++) c = c * (n - i) / (i + 1); return c }
  for (const [count, wins, win, loss, exact] of [[100, 79, 1, 2, 0.0911], [20, 80, 1, 1, 0.1118], [10, 90, 1, 1, 0.1943]]) {
    const s = luck.readCheck(`?type=trades&count=${count}&wins=${wins}&win=${win}&loss=${loss}&tries=20`), r = luck.test(s), fair = loss / (win + loss)
    let tail = 0
    for (let k = Math.round(count * wins / 100); k <= count; k++) tail += choose(count, k) * fair ** k * (1 - fair) ** (count - k)
    near(r.chance, 1 - (1 - tail) ** 20, 1e-6); near(r.chance, exact); assert.equal(r.verdict, 'luck')
    assert.ok(r.needed > count, `${r.needed}`); near(luck.test({ ...s, count: r.needed }).chance, 0.05)
    assert.equal(r.chance > 0.5, r.luckBest > (wins * win - (100 - wins) * loss) / 100)
    assert.equal(luck.pile(s, r).balls.filter(b => b.past).length, Math.round(r.chance * 125))
  }
})

check('the words agree with the numbers', () => {
  const page = q => { const s = luck.readCheck(q), r = luck.test(s); return { r, html: luck.checkVerdictHTML(s, r) + luck.checkFiguresHTML(s, r) } }
  for (const years of [31, 31.7]) { const { r, html } = page(`?years=${years}`); assert.equal(r.verdict, 'luck'); assert.doesNotMatch(html, /good 5%|<b>5%/) }
  assert.match(page('?years=32').html, /Passes now/)
  assert.match(page('?lead=2&swing=4&years=10.5&tries=1').html, /You have 10\.5/)
  assert.match(page('?type=trades&wins=50').html, /It broke even/); assert.match(page('?type=trades&wins=40&win=1.5&loss=1').html, /It broke even/)
  assert.match(page('?lead=0').html, /only matched the market/)
  assert.doesNotMatch(page('?lead=0.1&swing=40').html, /ahead first/); assert.match(page('?type=trades&wins=50.01&count=1000').html, /10 million\+ trades/)
})

check('pasted trades are read right in any layout, or refused, never read wrong', () => {
  const next = random(21), sets = Array.from({ length: 12 }, (_, set) => Array.from({ length: 24 + set * 9 }, () => Math.round((next() - 0.6) * (set % 3 ? 900 : 9000)) / (set % 2 ? 1 : 100) || 1))
  const group = (x, mark) => { const [a, b] = Math.abs(x).toFixed(2).split('.'); return (x < 0 ? '-' : '') + a.replace(/\B(?=(\d{3})+$)/g, mark) + '.' + b }
  const numbers = { plain: String, two: x => x.toFixed(2), thousands: x => group(x, ','), spaced: x => group(x, ' '), brackets: x => x < 0 ? `(${-x})` : `${x}`, after: x => x < 0 ? `${-x}-` : `${x}`, dollars: x => x < 0 ? `-$${-x}` : `$${x}`, minus: x => String(x).replace('-', '−'), quoted: x => `"${group(x, ',')}"`, comma: x => x.toFixed(2).replace('.', ','), 'comma after': x => Math.abs(x).toFixed(2).replace('.', ',') + (x < 0 ? '-' : ''), 'comma one': x => x.toFixed(1).replace('.', ','), euro: x => group(x, ' ').replace('.', ',') + ' €' }
  const lines = { alone: x => x, comma: (x, i) => `${i + 1},${x}`, 'comma and space': (x, i) => `${i + 1}, ${x}`, space: (x, i) => `${i + 1} ${x}`, tab: (x, i) => `${i + 1}\tXAUUSD\t${x}`, semicolon: (x, i) => `${i + 1};${x}`, date: (x, i) => `05.01.2026 10:${10 + i % 50} XAUUSD ${x}`, csv: (x, i) => `2026-01-05,XAUUSD,2650.10,${x}` }
  let read = 0
  for (const list of sets) for (const [a, write] of Object.entries(numbers)) for (const [b, line] of Object.entries(lines)) for (const top of ['', 'Trade,Profit\n']) {
    const s = luck.readPaste(top + list.map((x, i) => line(write(x), i)).join('\r\n'), 'trades'), mean = list.reduce((p, x) => p + x, 0) / list.length
    if (s.error) continue
    read++; assert.ok(Math.abs(s.mean - mean) < 0.06, `${a}, ${b}: ${s.mean} is not ${mean}`)
  }
  assert.ok(read > 1000, `read ${read}`)
  for (const b of Object.keys(lines)) for (const a of ['plain', 'two', 'minus', 'after', 'brackets']) assert.equal(luck.readPaste(sets[1].map((x, i) => lines[b](numbers[a](x), i)).join('\n'), 'trades').n, sets[1].length, `${a}, ${b}`)
})

check('unfinished rows, decimal commas and percent signs are not misread', () => {
  const rows = Array.from({ length: 60 }, (_, i) => `XAUUSD\t2650.10\t${i % 11 === 10 ? '' : i % 2 ? 90 : -100}`), open = luck.readPaste(rows.join('\n'), 'trades')
  assert.equal(open.skipped, 5); assert.ok(open.mean < 0)
  assert.match(luck.readPaste(rows.map((r, i) => i % 4 ? r : 'open').join('\n'), 'trades').error, /couldn’t read every line.*“open”/)
  const months = (write, i) => Array.from({ length: 48 }, (_, k) => write([k % 5 - 1.3, k % 3 - 0.8], k)).join('\n'), comma = x => x.toFixed(1).replace('.', ',')
  for (const mark of ['  ', '\t', ';']) assert.match(luck.readPaste(months(([a, b]) => `05.01.2026${mark}${comma(a)}${mark}${comma(b)}`), 'stocks').error, /decimals with a point/)
  const plain = luck.readPaste(months(([a, b]) => `${a / 100} ${b / 100}`) + '\n1.2 0.05', 'stocks'), percent = luck.readPaste(months(([a, b]) => `${a}% ${b}%`) + '\n120% 5%', 'stocks')
  assert.ok(plain.fractions && !percent.fractions); near(plain.mean, percent.mean, 1e-9)
  assert.ok(!luck.readPaste(months(([a, b]) => `${a / 60}% ${b / 60}%`), 'stocks').fractions)
})

check('a link keeps exact counts and results close to the market', () => {
  assert.match(luck.writeCheck(luck.readCheck('?type=trades&count=123456')), /count=123456&/)
  const s = luck.fromPaste('stocks', { n: 60, mean: 0.004, swing: 0.0125, df: 14 }, 1), again = luck.readCheck(luck.writeCheck(s))
  near(luck.test(again).chance, luck.test(s).chance, 1e-3); assert.ok(again.swing < 0.1)
})

check('the page’s styles stay on the page', async () => {
  const { readFile } = await import('node:fs/promises'), css = await readFile(new URL('../site/styles/check.css', import.meta.url), 'utf8')
  assert.doesNotMatch(css, /(^|[},])\s*#(chart|verdict|figures|hint|try)\b/m) // these names are used on the main page too
})
