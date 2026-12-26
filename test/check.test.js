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
  assert.equal(trades.n, 20); near(trades.mean, (1250.5 - 300 - 45.5 - 12) / 4, 1e-9); assert.equal(trades.skipped, 1); assert.match(luck.pasteNote(trades, 'trades'), /left out 1 line/); assert.equal(trades.wins, 25)
  const mine = Array.from({ length: 48 }, (_, k) => +(k % 5 - 1.3).toFixed(1)), market = Array.from({ length: 48 }, (_, k) => +(k % 3 - 0.8).toFixed(1)), first = luck.readPaste(mine.join('\n'), 'stocks', market.join('\n'))
  assert.equal(first.n, 48); assert.match(luck.pasteNote(first, 'stocks'), /Read 48 months\. Compounded, you made \d\.\d% a year and the market \d\.\d%\. Does/)
  for (const [write, top, end] of [[x => `${x}%`, 'Return %\n', '\n'], [x => (x / 100).toFixed(4), 'Portfolio\n', ''], [x => `${x.toFixed(2)} %`, '', '\n\n'], [x => x < 0 ? `(${-x}%)` : `${x}%`, 'S&P 500\n', '\r\n'], [x => `"${x}"`, '', '']]) {
    const s = luck.readPaste(top + mine.map(write).join('\r\n') + end, 'stocks', market.join('\n')); assert.equal(s.error, undefined); near(s.mean, first.mean, 1e-9)
  }
})

check('refuses what it can’t test', () => {
  const says = (words, ...paste) => assert.match(luck.readPaste(...paste).error ?? 'no error', words), good = '1.2\n-3\n2.4\n'.repeat(12)
  says(/at least 20/, '1\n2\n3', 'trades'); says(/same result/, '5\n'.repeat(30), 'trades'); says(/at least 24/, '1\n-2\n', 'stocks')
  says(/no month with a loss/, '10250.5\n10310.1\n'.repeat(20), 'stocks', good); says(/same as the market/, good, 'stocks', good)
  says(/36 months of your own and 33/, good, 'stocks', '1.2\n-3\n2\n'.repeat(11)); says(/^The market’s returns: .*at least 24/, good, 'stocks', '1\n-1'); says(/second box/, good, 'stocks', ' '); says(/Line 5 is empty/, '1\n-2\n3\n-1\n\n' + good, 'stocks', good)
  says(/amounts of money/, '$29\n-$17\n$31\n'.repeat(12), 'stocks', good); says(/% sign/, '0.3\n-0.2\n0.4\n'.repeat(12), 'stocks', good); says(/200 years/, '1\n-1\n'.repeat(1300), 'stocks', good)
  for (const table of [i => `2023,${i % 12 + 1},${i % 3 - 1}.5%`, i => `Jan 22 ${i % 3 - 1}.5%`, i => `Jan 22,${i % 3 - 1}.5%`, i => `${36 - i}\t${i % 3 - 1}.5%`, i => `2022-01\t${i % 3 - 1}.5%\t-4%`, i => `2023-01  ${i % 3 - 1}.5`]) says(/one number a line/i, Array.from({ length: 36 }, (_, i) => table(i)).join('\n'), 'stocks', good)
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

check('a paste is read right or refused, never read wrong', () => {
  const next = random(21), sets = Array.from({ length: 12 }, (_, set) => Array.from({ length: 24 + set * 9 }, () => Math.round((next() - 0.6) * (set % 3 ? 900 : 9000)) / (set % 2 ? 1 : 100) || 1))
  const group = (x, mark) => { const [a, b] = Math.abs(x).toFixed(2).split('.'); return (x < 0 ? '-' : '') + a.replace(/\B(?=(\d{3})+$)/g, mark) + '.' + b }, sign = x => x < 0 ? '-' : '', size = x => Math.abs(x)
  const clear = { plain: String, two: x => x.toFixed(2), thousands: x => group(x, ','), spaced: x => group(x, ' '), brackets: x => x < 0 ? `(${-x})` : `${x}`, after: x => size(x) + sign(x), dollars: x => `${sign(x)}$${size(x)}`, minus: x => String(x).replace('-', '−'), quoted: x => `"${group(x, ',')}"`, code: x => `${sign(x)}USD ${size(x)}`, ringgit: x => `${sign(x)}RM${size(x)}`, bracketed: x => x < 0 ? `(USD ${-x})` : `USD ${x}`, r: x => `${x}R`, pips: x => `${x} pips`, accounting: x => x < 0 ? ` $ (${-x}) ` : ` $ ${x} `, percent: x => `${x}%`, percentAfter: x => `${size(x)}%${sign(x)}` }
  const unclear = { comma: x => x.toFixed(2).replace('.', ','), euro: x => group(x, ' ').replace('.', ',') + ' €', word: x => `${x < 0 ? 'Loss' : 'Win'} ${size(x)}` }
  const columns = [(x, i) => `${i + 1},${x}`, (x, i) => `${i + 1} ${x}`, (x, i) => `${i + 1}\t${x}`, (x, i) => `${i + 1};${x}`, (x, i) => `05.01.2026 10:${10 + i % 50} XAUUSD ${x}`]
  for (const list of sets) for (const [name, write] of Object.entries({ ...clear, ...unclear })) {
    const lines = list.map(write), s = luck.readPaste(['Profit', ...lines].join('\r\n'), 'trades')
    if (name in unclear) assert.ok(s.error, name)
    else { assert.equal(s.error, undefined, name); assert.equal(s.n, list.length); near(s.sum, list.reduce((a, x) => a + x, 0), 1e-6) }
    for (const line of columns) assert.ok(luck.readPaste(lines.map(line).join('\n'), 'trades').error, `${name}: ${line(lines[0], 0)}`)
  }
})

check('lists that would flatter a strategy are refused, with the reason', () => {
  const says = (text, words) => assert.match(luck.readPaste(text, 'trades').error ?? 'no error', words), mix = Array.from({ length: 60 }, (_, i) => i % 3 ? -60 : 45.5)
  for (const top of ['Balance', '$ Balance', 'Running P&L', 'P/L to date', '% cumulative', 'Account value']) says(top + '\n' + mix.join('\n'), /running total/)
  says(mix.map(Math.abs).join('\n'), /no losing trade/); says(mix.map((x, i) => i % 10 ? x : '########').join('\n'), /####/); says(mix.map((x, i) => i % 4 ? x : 'open').join('\n'), /14 lines have no number/)
  says('Profit\n' + '1.250\n-300\n'.repeat(20) + 'Total 5,300.00', /thousands/); says(mix.join(', '), /one number a line/i); says(mix.map(x => `${x}`.replace('.', ',')).join('\n'), /decimals with a point/)
  const next = random(31); let passed = 0, honest = 0
  for (let k = 0; k < 200; k++) {
    let sum = 0
    const list = Array.from({ length: 100 }, () => Math.round((next() + next() - 1) * 1000) / 10), run = list.map(x => (sum += x).toFixed(1))
    if (!luck.readPaste(run.join('\n'), 'trades').error) passed++
    if (luck.readPaste(list.join('\n'), 'trades').error) honest++
  }
  assert.equal(luck.readPaste(Array.from({ length: 60 }, (_, i) => i % 12 < 5 ? 238 : -207).join('\n'), 'trades').n, 60) // long streaks are fine
  assert.ok(passed <= 2 && honest === 0, `${passed} running totals read, ${honest} honest lists refused`)
})

check('a total under the column is left out, a real last trade is not', () => {
  const next = random(8), mix = Array.from({ length: 60 }, (_, i) => i % 3 ? -60 : 45.5)
  for (const end of [-1490, 'Total -1,490.00']) { const s = luck.readPaste([...mix, end].join('\n'), 'trades'); assert.ok(s.total && s.n === 60); assert.match(luck.pasteNote(s, 'trades'), /60 trades: 20 won, 40 lost, −1,490\.00 in total.*the total/) }
  let found = 0
  for (let k = 0; k < 200; k++) { const list = Array.from({ length: 80 }, () => (next() - 0.4) * 100), sum = list.reduce((a, x) => a + x, 0); if (Math.abs(sum) < 100) found++; else found += luck.readPaste([...list, sum].map(x => x.toFixed(k % 3)).join('\n'), 'trades').n === 80 }
  assert.ok(found >= 198, `${found} of 200 totals found`)
  const even = Array.from({ length: 41 }, (_, k) => k === 40 || k * 7 % 20 < 7 ? 2 : -1); assert.equal(luck.readPaste(even.join('\n'), 'trades').n, 41)
})

check('months: sums, headings and shares', () => {
  const mine = '6 -3 -4 8 0 2 -1 -2 -1 3 9 1 0 1 2 6 -1 -1 -1 1 1 5 2 -1 1 4 -2 3 0 -2 -1 4 -2 1 -2 8'.split(' '), market = '-1 2 2 -2 1 -5 -3 1 1 6 1 2 1 2 -8 1 -3 2 0 2 3 -3 0 5 4 -8 -1 7 -5 -4 1 5 0 3 4 9'.split(' '), read = (a, b) => luck.readPaste(a.join('\n'), 'stocks', b.join('\n'))
  assert.equal(read(mine, market).n, 36) // a real last month stays
  const a = mine.map(x => x * 1.1).map(x => x.toFixed(2)), b = market.map(x => (x * 0.7 + 0.31).toFixed(2)), sum = l => l.reduce((p, x) => p + Number(x), 0).toFixed(2)
  for (const pair of [[[...a, sum(a)], b], [a, [...b, sum(b)]], [[...a, sum(a)], [...b, sum(b)]]]) { const s = read(...pair); assert.equal(s.n, 36); assert.ok(s.total) }
  for (const top of ['S&P 500 Total Return', 'Total return', 'NAV return', 'Nasdaq 100', 'Russell 2000']) assert.equal(read(a, [top, ...b]).n, 36, top)
  assert.match(read(a, ['Cumulative return', ...b]).error, /delete the heading/); assert.match(luck.pasteNote(read(a.map(x => x / 100), b), 'stocks'), /0\.01 as 1%/)
  const trades = Array.from({ length: 60 }, (_, i) => i % 3 ? -60 : 45.5)
  for (const top of ['Closed P&L', 'Total P&L', 'Profit (account currency)']) assert.equal(luck.readPaste([top, ...trades].join('\n'), 'trades').n, 60, top)
  const r = '-1 -1 -1 -1 1 1 1 -1 -1 -1 -1 -1 1 2 -1 -1 -1 -1 -1 2 -1 -1 1 2 2 -1 1 2 5 1 -1 -1 -1 -1 -1 3 5 -1 4 1 1 5 4 1 -1 -1 2 -1 2 1 -1 -1 -1 -1 -1 -1 5 -1 -1 -1 12'.split(' ')
  assert.equal(luck.readPaste(r.join('\n'), 'trades').n, 61)
})

check('hostile text is refused quickly', () => {
  const good = '12\n-7\n9\n'.repeat(9), start = performance.now()
  for (const line of ['12.5' + ' '.repeat(5e4) + 'closed', '1'.repeat(1e6), '1 '.repeat(5e5), '(' + ' '.repeat(1e5) + '1', '9a'.repeat(5e5), '1,'.repeat(5e5)]) for (const kind of ['trades', 'stocks']) assert.ok(luck.readPaste(good + line, kind, good).error)
  assert.ok(luck.readPaste(('12' + ' '.repeat(150) + 'XAUUSD buy\n').repeat(3000), 'trades').error)
  assert.ok(performance.now() - start < 3000, `${performance.now() - start} ms`)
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
