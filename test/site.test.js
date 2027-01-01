import assert from 'node:assert/strict'
import { deflateRawSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { align, parseTable, unzip } from '../lib/french.js'
import { costIn, costs, inMarket, mixes, run, strategyId } from '../lib/strategies.js'
import { lead, luckTest, perYear, random, windows, worstDrop } from '../lib/stats.js'
import { check, decadesOf, score, verdict } from '../lib/results.js'
import worker, { createLatest } from '../worker/index.js'
import { homePage } from '../lib/page.js'
import { usable } from '../lib/usable.js'
import * as view from '../site/view.js'
import { bins, marbles, plan } from '../site/3d/luck.js'

const results = JSON.parse(await readFile(new URL('../data/results.json', import.meta.url), 'utf8'))
const board = JSON.parse(await readFile(new URL('../data/scoreboard.json', import.meta.url), 'utf8'))
const near = (a, b, d = 1e-9) => assert.ok(Math.abs(a - b) < d, `${a} is not ${b}`)

function zip(text) {
  const body = deflateRawSync(text), local = Buffer.alloc(30), entry = Buffer.alloc(46), end = Buffer.alloc(22)
  local.writeUInt32LE(0x04034b50); entry.writeUInt32LE(0x02014b50); entry.writeUInt16LE(8, 10); entry.writeUInt32LE(body.length, 20)
  end.writeUInt32LE(0x06054b50); end.writeUInt32LE(30 + body.length, 16)
  return Buffer.concat([local, body, entry, end])
}

test('reads the right table and column, and rejects damaged files', () => {
  const text = 'Notes\n\n  Average Value Weighted Returns -- Monthly\n,A,B\n202611, 1.00, 2.00\n202612,-99.99, 3.00\n202701, 1.50,-4.00\n\n  Average Equal Weighted Returns -- Monthly\n,A,B\n202611,9,9\n'
  const spec = { table: 'Average Value Weighted Returns -- Monthly', columns: { value: 'B' } }
  assert.deepEqual([...parseTable(unzip(zip(text)), spec)], [[202611, { value: 0.02 }], [202612, { value: 0.03 }], [202701, { value: -0.04 }]])
  assert.equal(parseTable(text, { ...spec, columns: { value: 'A' } }).get(202612).value, null)
  assert.throws(() => parseTable(text, { ...spec, columns: { value: 'C' } }), /Column missing/)
  assert.throws(() => parseTable(text.replace('202612', '202702'), spec), /out of order/)
  assert.throws(() => unzip(Buffer.from('<html>Service unavailable</html>')), /Not a zip/)
})

test('a missing month stops the update', () => {
  const month = value => new Map([[202701, { value }]]), market = new Map([[202701, { excess: 0.01, cash: 0.001 }]])
  assert.equal(align({ market, rising: month(0.02) }, 202701).months.length, 1)
  assert.throws(() => align({ market, rising: month(null) }, 202701), /No rising return/)
  assert.throws(() => align({ market, rising: month(0.3) }, 202701), /too far from/)
})

test('the safety exit never uses the month it is deciding about', () => {
  const history = Array(12).fill(0.01), market = [0.01, -0.3, 0.02, 0.02]
  assert.deepEqual(inMarket(market, history), [1, 1, 0, 0])
  assert.deepEqual(inMarket([0.01, 0.9, 0.02, 0.02], history).slice(0, 2), [1, 1])
})

test('costs are charged on both sides of every trade, and once per switch', () => {
  const data = { months: [202701, 202702, 202703], market: [0, -0.3, 0], cash: [0.001, 0.001, 0.001], history: Array(12).fill(0.01), ideas: { rising: [0.02, 0.02, 0.02], cheap: [0, 0, 0] } }
  const [rising, , both] = mixes
  near(run(data, rising, false, [[0, 0.01]])[0], 0.02 - 2 * 0.25 * 0.01)
  near(run(data, both, false, [[0, 0.01]])[0], (0.02 - 0.005 + 0 - 0.0006) / 2)
  const exit = run(data, rising, true, [[0, 0.01]])
  near(exit[1], 0.015); near(exit[2], 0.001 - 0.01)
})

test('costs follow the calendar', () => {
  assert.deepEqual([196307, 197504, 197505, 199012, 199101, 202610].map(m => costIn(costs.real, m)), [0.01, 0.01, 0.006, 0.006, 0.0025, 0.0025])
  assert.equal(costIn(costs.modern, 196307), 0.0025)
})

test('a new decade joins after twelve months and the old one stops', () => {
  const months = to => { const out = []; for (let y = 1963; y <= 2031; y++) for (let m = y === 1963 ? 7 : 1; m <= 12; m++) if (y * 100 + m <= to) out.push(y * 100 + m); return out }
  assert.equal(decadesOf(months(203011)).at(-1).name, '2020s')
  const [before, last] = decadesOf(months(203112)).slice(-2)
  assert.deepEqual([before.to - before.from, last.name, last.to - last.from], [120, '2030s', 24])
})

test('statistics match hand calculations', () => {
  near(perYear(Array(24).fill(0.01)), 1.01 ** 12 - 1)
  near(worstDrop([0.1, -0.5, 0.2, -0.3]), 0.5 * 1.2 * 0.7 - 1)
  const w = windows(lead([...Array(12).fill(0.01), ...Array(12).fill(0)], Array(24).fill(0)), 1)
  near(w.ahead, 12 / 13); near(w.worst, 0, 1e-12)
})

test('the luck test finds a real edge and rejects luck', () => {
  const next = random(3), noise = () => Array.from({ length: 600 }, () => (next() + next() + next() - 1.5) / 25)
  const leads = Array.from({ length: 30 }, noise)
  assert.ok(luckTest(leads, { rounds: 2000 }).every(t => t.chance > 0.05))
  leads[4] = leads[4].map(x => x + 0.005)
  const tested = luckTest(leads, { rounds: 2000 })
  assert.ok(tested[4].chance < 0.01)
  assert.ok(tested.every(t => t.chance >= t.alone), 'trying 30 can only make luck more likely')
  assert.deepEqual(tested, luckTest(leads, { rounds: 2000 }))
})

test('verdicts', () => {
  assert.equal(verdict(-0.1, 0.01, 1, 0.01), 'behind')
  assert.equal(verdict(1, 0.051, 1, 0.01), 'luck')
  assert.equal(verdict(1, 0.05, 1, 0.06), 'unproven')
  assert.equal(verdict(1, 0.05, 1, 0.05), 'won')
})

test('a suspicious update is refused', () => {
  const copy = () => structuredClone(results)
  check(copy(), results)
  const older = copy(); older.through = 202601; assert.throws(() => check(older, results), /ends earlier/)
  const moved = copy(); moved.strategies[3].costs.low.lead += 0.4; assert.throws(() => check(moved, results), /moved by/)
  const rewritten = copy(); rewritten.strategies[9].costs.real.decades[1] += 1.1; assert.throws(() => check(rewritten, results), /1970s changed/)
  const flipped = copy(); flipped.strategies[0].costs.real.verdict = 'won'; assert.throws(() => check(flipped, results), /without a new month/)
  const gap = copy(); gap.strategies[0].costs.low.lead = null; assert.throws(() => check(gap, results), /missing/)
})

test('scores are added once and never changed', () => {
  const data = value => ({ months: [202612, 202701, 202702], market: [0, 0.01, 0.01], cash: [0, 0, 0], history: Array(12).fill(0.01), ideas: { rising: [1, value, value], cheap: [1, value, value], profitable: [1, value, value], calm: [1, value, value] } })
  const empty = { ...board, rows: [] }
  const first = score(empty, data(0.03), '2027-04-01')
  assert.deepEqual(first.rows.map(r => r.month), [202701, 202702])
  near(first.rows[0].rcpq, 2 - 2 * 0.25 * (0.25 + 0.03 + 0.03 + 0.15) / 4, 0.0051)
  assert.deepEqual(score(first, data(-0.5), '2027-05-01').rows, first.rows)
})

test('published results are complete, hold no raw data, and every choice can be drawn', () => {
  assert.equal(new Set(results.strategies.map(s => s.id)).size, 30)
  assert.deepEqual(results.strategies.map(s => s.id), [false, true].flatMap(x => mixes.map(m => strategyId(m, x))))
  for (const s of results.strategies) for (const c of Object.keys(costs)) {
    const [mix, exit] = s.id.split('-'), state = view.readState(view.writeState({ mix, exit: !!exit, costs: c }))
    assert.equal(view.find(results, state).id, s.id)
    const html = ['verdictHTML', 'chartHTML', 'figuresHTML', 'decadesHTML'].map(f => view[f](results, state)).join('')
    assert.doesNotMatch(html, /NaN|undefined|null|Infinity/)
  }
  assert.deepEqual(view.readState('?mix=zz&costs=<b>'), view.start)
  assert.ok(results.strategies[0].costs.real.line.length < 200)
})

test('only complete results are usable', () => {
  assert.ok(usable(results, board))
  const broken = change => { const r = structuredClone(results), b = structuredClone(board); change(r, b); return usable(r, b) }
  assert.equal(broken(r => { r.strategies.pop() }), false)
  assert.equal(broken(r => { r.strategies[2].costs.real.lead = '<script>' }), false)
  assert.equal(broken(r => { r.strategies[2].costs.low.line[5] = null }), false)
  assert.equal(broken(r => { r.decades[0] = '<b>' }), false)
  assert.equal(broken(r => { delete r.luck }), false)
  assert.equal(broken(r => { r.luck.real[3] = '<b>' }), false)
  assert.equal(broken(r => { delete r.strategies[4].costs.low.score }), false)
  assert.equal(broken(r => { r.strategies[0].costs.real.verdict = 'toString' }), false)
  assert.equal(broken((r, b) => { b.rows = [{ month: 202701, rcp: 1 }] }), false)
  assert.equal(broken((r, b) => { b.rows = [{ month: 202701, recorded: '2027-03-05', rcp: 1.2, rcpq: -0.4 }] }), true)
  for (const x of [null, {}, [], 'text']) assert.equal(usable(x, board), false)
})

test('the website shows new results, and keeps the last good copy when something fails', async () => {
  let time = 0, calls = 0, answer
  const request = async url => { calls++; const x = answer(url); if (x instanceof Error) throw x; return new Response(typeof x === 'string' ? x : JSON.stringify(x), { status: x === '' ? 500 : 200 }) }
  // Months are counted from the saved data, so this test still works after every update.
  const step = (m, n) => { const k = Math.floor(m / 100) * 12 + m % 100 - 1 + n; return Math.floor(k / 12) * 100 + k % 12 + 1 }
  const next = step(results.through, 1), newer = { ...results, through: next }, contest = JSON.parse(readFileSync(new URL('../data/contest.json', import.meta.url), 'utf8'))
  const serve = (r, c = contest) => url => url.endsWith('results.json') ? r : url.endsWith('contest.json') ? c : board
  const latest = createLatest(request, () => time)
  answer = () => Error('offline'); assert.equal((await latest()).results.through, results.through)
  assert.equal((await latest()).results.through, results.through); assert.equal(calls, 3, 'waits a minute before trying again')
  time += 61_000; answer = serve(newer); assert.equal((await latest()).results.through, next)
  for (const bad of [() => '', () => '<html>', serve({ ...newer, strategies: [] }), serve({ ...results, through: step(results.through, -1) })]) {
    time += 31 * 60_000; answer = bad; assert.equal((await latest()).results.through, next)
  }
  assert.match(homePage({ name: 'Test', url: 'https://example.com', repo: '' }, newer, board, contest), new RegExp(`Data through ${view.monthName(next)}`))
  // A failed contest file is tried again after a minute and never hides the results. A new record replaces an old one.
  const row = { month: 203001, ai: 'HALF', rule: 'FULL', reason: 'x', votes: ['HALF', 'HALF', 'HALF'], score: null }
  time += 31 * 60_000; answer = serve(newer, ''); await latest(); time += 61_000
  answer = serve(newer, { ...contest, fingerprint: 'one', rows: [row, { ...row, month: 203002 }] }); assert.equal((await latest()).contest.rows.length, 2)
  time += 31 * 60_000; answer = serve(newer, { ...contest, fingerprint: 'one', rows: [row] }); assert.equal((await latest()).contest.rows.length, 2)
  time += 31 * 60_000; answer = serve(newer, { ...contest, fingerprint: 'two', rows: [] }); assert.equal((await latest()).contest.rows.length, 0)
})

test('every marble tells the truth', () => {
  for (const [name, luck] of Object.entries(results.luck)) {
    assert.equal(luck.reduce((a, b) => a + b, 0), 10_000)
    for (const s of results.strategies) {
      const { score, chance } = s.costs[name], { list, flagBin, beat, flag } = plan(luck, score, chance)
      assert.equal(list.length, marbles); assert.equal(list.filter(m => m.beat).length, beat); assert.equal(beat, Math.round(chance * marbles))
      assert.ok(list.every(m => m.beat ? m.bin >= flagBin : m.bin <= flagBin), 'orange marbles lie past the flag')
      assert.ok(flag >= 0 && flag <= bins)
      // The piles keep the real shape: no bin is more than two marbles away from its share.
      luck.forEach((n, i) => assert.ok(Math.abs(list.filter(m => m.bin === i).length - n / 10_000 * marbles) <= 2, `${s.id} ${name} bin ${i}`))
    }
  }
})

test('a bet is judged by the verdict and nothing else', () => {
  assert.deepEqual(['won', 'unproven', 'luck', 'behind'].map(v => view.betWon('skill', v)), [true, true, false, null])
  assert.deepEqual(['won', 'unproven', 'luck', 'behind'].map(v => view.betWon('luck', v)), [false, false, true, null])
  for (const r of results.strategies) for (const costs of ['real', 'modern', 'low']) for (const bet of ['skill', 'luck']) {
    const [mix, exit] = r.id.split('-'), html = view.verdictHTML(results, { mix, exit: !!exit, costs }, bet, { right: 1, total: 2 }), right = view.betWon(bet, r.costs[costs].verdict)
    assert.match(html, right === null ? /Neither! It lost/ : right ? /class="call yes"><b>Good call/ : /class="call no"/); assert.doesNotMatch(html, /undefined|NaN/)
  }
})

test('the four ways to win show the numbers of the study', () => {
  const page = homePage({ name: 'Test', url: 'https://example.com', repo: '' }, results, board), rules = JSON.parse(readFileSync(new URL('../data/rules.json', import.meta.url), 'utf8'))
  const rows = [...page.matchAll(/data-return="([-\d.]+)" data-drop="([-\d.]+)"/g)].map(m => [Number(m[1]), Number(m[2])])
  assert.equal(rows.length, 4)
  for (const id of ['THIRDS', 'T10L', 'REG']) { const r = rules.rules.find(x => x.id === id); assert.ok(rows.some(([a, b]) => Math.abs(a - r.perYear) < 0.06 && Math.abs(b - r.drop) < 0.6), id) }
  assert.match(page, /None of the 24 rules/)
})

test('the scoreboard page reads well with scores', () => {
  const rows = [{ month: 202701, recorded: '', rcp: 1.2, rcpq: -0.4 }, { month: 202702, recorded: '', rcp: -0.5, rcpq: -0.1 }]
  const page = homePage({ name: 'Test', url: 'https://example.com', repo: '' }, results, { ...board, rows })
  assert.match(page, /Ahead in 1 of 2 months/); assert.match(page, /Ahead in 0 of 2 months/); assert.match(page, /add up to \+0.7 points/)
  assert.doesNotMatch(page, /undefined|NaN|No scores yet/)
})

test('other addresses go to the static files, and nothing can be sent', async () => {
  const env = { ASSETS: { fetch: async () => new Response('asset') } }
  assert.equal(await (await worker.fetch(new Request('https://x.test/style.css'), env)).text(), 'asset')
  assert.equal((await worker.fetch(new Request('https://x.test/', { method: 'POST' }), env)).status, 405)
})
