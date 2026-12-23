import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { dataFor, decide, factsOf, fingerprint, judge, monthToDecide, play, question, ruleChoice, scoreContest, signalNext, system } from '../lib/contest.js'
import { ask, body, readAnswer } from '../lib/gemini.js'
import { homePage } from '../lib/page.js'
import { usableContest } from '../lib/usable.js'

const read = p => JSON.parse(readFileSync(new URL(`../data/${p}.json`, import.meta.url), 'utf8'))
const saved = read('contest'), results = read('results'), board = read('scoreboard'), site = { name: 'Test', url: 'https://example.com', repo: 'https://example.com/repo' }
const empty = { fingerprint: 'x', rows: [], pending: null, verdict: null, closed: null }
const made = (months, market, cash = market.map(() => 0.002)) => ({ months, market, cash, history: Array(12).fill(0.01), ideas: {} })
const three = (...c) => c.map(choice => ({ choice, reason: `Because ${choice}.`, model: 'm', cost: 0.004 }))
const facts = (market = [0.01, 0.02]) => factsOf(made([202610, 202611], market))

test('the published contest matches its locked rules', () => {
  assert.equal(saved.fingerprint, fingerprint(body))
  assert.ok(usableContest(saved))
})

test('decisions are for the next month, from the 20th to the 25th', () => {
  const at = d => monthToDecide(new Date(d + 'T07:23:00Z'))
  assert.deepEqual([at('2026-12-19'), at('2026-12-20'), at('2027-01-25'), at('2027-01-26')], [null, 202701, 202702, null])
})

test('the plain rule uses the same signal as the safety exit', () => {
  for (const last of [0.03, -0.02, -0.06, -0.2]) for (const other of [0.01, -0.03]) {
    const data = made([202610, 202611], [other, last]), f = factsOf(data)
    assert.equal(ruleChoice(f) === 'FULL', signalNext(data) === 1)
    assert.match(question(202702, f), f.above ? /\(above\)/ : /\(below or equal\)/)
  }
})

test('the question holds whole, rounded figures and never last month alone', () => {
  const f = facts(), text = question(202702, f)
  assert.match(text, /^Decide for February 2027\./); assert.match(text, /end of November 2026/)
  assert.doesNotMatch(text, /undefined|NaN|last month:/); assert.ok(!('return1' in f))
  for (const k of ['return3', 'return6', 'return12', 'fromTop', 'swing12']) assert.ok(Number.isInteger(f[k]), k)
})

test('the majority decides, and a month is decided once', () => {
  const one = decide(empty, 202702, facts(), three('HALF', 'FULL', 'HALF'), { today: '2027-01-20' })
  assert.deepEqual([one.rows[0].ai, one.rows[0].rule, one.rows[0].reason, one.closed, one.rows[0].spent], ['HALF', 'FULL', 'Because HALF.', null, 0.012])
  assert.throws(() => decide(one, 202702, facts(), three('FULL', 'FULL', 'FULL')), /already decided/)
  assert.ok(usableContest(one)); assert.equal(empty.rows.length, 0)
})

test('without an answer Gemini keeps its position, and the plain rule goes on', () => {
  assert.deepEqual(decide(empty, 202702, facts(), three('FULL')).rows, [])
  const start = decide(empty, 202702, facts(), three('HALF', 'HALF', 'HALF'))
  const c = decide(start, 202704, facts(), three('FULL', 'FULL'), { ruleFor: m => m === 202703 ? 'HALF' : 'FULL' })
  assert.deepEqual(c.rows.map(r => [r.month, r.ai, r.rule, r.votes?.length, r.partial]), [[202702, 'HALF', 'FULL', 3, null], [202703, 'HALF', 'HALF', undefined, []], [202704, 'HALF', 'FULL', undefined, ['FULL', 'FULL']]])
  assert.equal(c.closed, null); assert.ok(usableContest(c))
  assert.match(decide(c, 202705, facts(), []).closed, /three months/)
})

test('three missed months close the contest, also when Gemini answers again later', () => {
  const start = decide(empty, 202702, facts(), three('HALF', 'HALF', 'HALF'))
  assert.equal(decide(start, 202705, facts(), three('FULL', 'FULL', 'FULL')).closed, null) // two missed
  const c = decide(start, 202709, facts(), three('FULL', 'FULL', 'FULL'))
  assert.deepEqual(c.rows.map(r => r.month), [202702, 202703, 202704, 202705]); assert.match(c.closed, /three months/); assert.ok(usableContest(c))
  assert.throws(() => decide(c, 202710, facts(), three('FULL', 'FULL', 'FULL')), /closed/)
  const page = homePage(site, results, board, c); assert.match(page, /Closed after 4 months/); assert.doesNotMatch(page, /Too early to tell/)
})

test('a missed month uses only data from before it', () => {
  const data = made([202610, 202611, 202612, 202701, 202702], [0.01, 0.02, -0.2, 0.3, 0.1])
  assert.deepEqual([202701, 202702, 202704, 202712].map(m => dataFor(m, data).months.at(-1)), [202610, 202611, 202701, 202702])
  assert.equal(dataFor(202702, data).market.length, 2)
})

test('returns and costs are right by hand', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-12, `${a} ${b}`)
  assert.deepEqual(play([1, 1], [0.1, -0.1], [0, 0]), [0.1, -0.1])
  const [a, b] = play([0.5, 0.5], [0.1, 0.02], [0, 0])
  near(a, 0.05 - 0.0025 * 0.5) // sells half
  near(b, 0.01 - 0.0025 * (0.55 / 1.05 - 0.5)) // the market half had grown, so a little is sold
})

test('a score is added when the month is known and never changes', () => {
  let c = decide(empty, 202702, facts(), three('HALF', 'HALF', 'HALF'), {})
  c = decide(c, 202703, facts(), three('FULL', 'FULL', 'FULL'), {})
  assert.equal(scoreContest(c, made([202612, 202701], [0, 0])).rows[0].score, null)
  const first = scoreContest(c, made([202701, 202702], [0.01, -0.1]))
  assert.deepEqual(first.rows.map(r => r.score), [{ ai: 5, rule: 0 }, null])
  const second = scoreContest(first, made([202701, 202702, 202703], [0.01, -0.5, 0.04]))
  assert.deepEqual(second.rows[0].score, { ai: 5, rule: 0 }); assert.ok(second.rows[1].score.ai < 0)
  assert.equal(scoreContest(empty, made([202701], [0])), empty)
})

test('the one test rewards timing, not caution', () => {
  const market = Array.from({ length: 60 }, (_, i) => i >= 40 && i < 50 ? -0.05 : 0.012), cash = market.map(() => 0.002)
  const good = judge(market.map(x => x < 0 ? 'HALF' : 'FULL'), market, cash)
  assert.ok(good.passed && good.lead > 1 && good.chance <= 0.05)
  assert.equal(judge(market.map(() => 'HALF'), market, cash).passed, false)
  assert.equal(judge(market.map(() => 'FULL'), market, cash).passed, false)
  assert.equal(judge(market.map(x => x < 0 ? 'FULL' : 'HALF'), market, cash).passed, false)
})

test('the result after 60 months also says how Gemini did against holding', () => {
  const months = Array.from({ length: 60 }, (_, i) => 202701 + Math.floor(i / 12) * 100 + i % 12), dull = i => i >= 40 && i < 50
  const data = made(months, months.map((_, i) => dull(i) ? 0.003 : 0.012), months.map(() => 0.003))
  let c = empty
  months.forEach((m, i) => { c = decide(c, m, facts(), dull(i) ? three('HALF', 'HALF', 'HALF') : three('FULL', 'FULL', 'FULL')) })
  assert.equal(scoreContest(c, { ...data, months: months.slice(0, 59) }).verdict, null)
  const done = scoreContest(c, data); assert.ok(usableContest(done))
  assert.ok(done.verdict.passed && done.verdict.overHold < 0) // good timing, yet no better than holding
  assert.match(homePage(site, results, board, done), /earned 0\.1 points a year less than always owning the market\. Its timing passed the test\. About 1 in 20/)
  assert.deepEqual(scoreContest(done, { ...data, market: data.market.map(() => 0) }).verdict, done.verdict)
})

test('answers are checked and cleaned', () => {
  assert.deepEqual(readAnswer('{"choice":"FULL","reason":" It\\n is  up. "}'), { choice: 'FULL', reason: 'It is up.' })
  assert.equal(readAnswer(JSON.stringify({ choice: 'HALF', reason: 'x'.repeat(900) })).reason.length, 240)
  for (const bad of ['', 'FULL', '{"choice":"BUY","reason":"x"}', '{"choice":"FULL"}', '{"choice":"FULL","reason":" "}', 'null']) assert.throws(() => readAnswer(bad))
})

test('calls to OpenRouter: good, retried and refused', async () => {
  const good = { model: 'google/gemini-4-hydrogen-20261112', choices: [{ finish_reason: 'stop', message: { content: '{"choice":"FULL","reason":"Up."}' } }], usage: { cost: 0.004 } }
  const run = async (...replies) => {
    let calls = 0
    const request = async (url, o) => {
      assert.equal(new URL(url).host, 'openrouter.ai'); assert.equal(o.headers.Authorization, 'Bearer secret'); assert.ok(!o.body.includes('secret'))
      const r = replies[Math.min(calls++, replies.length - 1)]
      if (r instanceof Error) throw r
      return new Response(typeof r.body === 'string' ? r.body : JSON.stringify(r.body), { status: r.status ?? 200 })
    }
    try { return { calls, answer: await ask(system, 'q', { key: 'secret', request, pause: 0 }), get n() { return calls } } } catch (e) { assert.ok(!e.message.includes('secret')); return { error: e.message, get n() { return calls } } }
  }
  const ok = await run({ body: good }); assert.deepEqual(ok.answer, { choice: 'FULL', reason: 'Up.', model: good.model, cost: 0.004 })
  for (const first of [{ status: 503, body: { error: { code: 503, message: 'busy' } } }, { body: { error: { code: '502', message: 'late failure' } } }, { body: { choices: [] } }, { status: 502, body: '<html>' }, TypeError('offline')]) {
    const r = await run(first, { body: good }); assert.equal(r.answer?.choice, 'FULL'); assert.equal(r.n, 2)
  }
  for (const [reply, words] of [[{ status: 401, body: { error: { code: 401, message: 'No auth' } } }, /401/], [{ status: 403, body: { error: { code: 403, message: 'Key limit exceeded' } } }, /limit/], [{ body: { ...good, model: 'google/gemini-helium' } }, /Another model/], [{ body: { ...good, choices: [{ finish_reason: 'length', message: { content: '' } }] } }, /stopped early/]]) {
    const r = await run(reply); assert.match(r.error, words); assert.equal(r.n, 1)
  }
  const never = await run({ status: 500, body: { error: { message: 'x' } } }); assert.equal(never.n, 3)
})

test('the page hides the contest until it starts, then shows it safely', () => {
  assert.doesNotMatch(homePage(site, results, board, empty), /id="contest"/)
  let c = decide(empty, 202702, facts(), [{ choice: 'HALF', reason: '<img src=x onerror=alert(1)> & "so"' }, ...three('HALF', 'FULL')], {})
  let page = homePage(site, results, board, c)
  assert.match(page, /choice for February 2027 is locked/); assert.match(page, /Too early to tell/); assert.doesNotMatch(page, /half in the market|reason for/)
  c = scoreContest(c, made([202702], [-0.1])); page = homePage(site, results, board, c)
  assert.match(page, /<strong>1 month ahead<\/strong>/); assert.match(page, /<strong>1 month the same<\/strong>/); assert.match(page, /over 1 month\. The monthly leads add up to \+5\.0 points\. In February 2027 it was half in the market/); assert.match(page, /2 out of 3 times/)
  assert.match(page, /&#60;img/); assert.doesNotMatch(page, /<img|undefined|NaN/)
})

test('a damaged contest file is refused', () => {
  const c = decide(empty, 202702, facts(), three('HALF', 'HALF', 'HALF'), {}), broken = f => { const x = structuredClone(c); f(x); return usableContest(x) }
  assert.ok(broken(() => {}))
  for (const f of [x => { x.rows[0].ai = '<b>' }, x => { x.rows[0].month = 'x' }, x => { x.rows[0].reason = 'x'.repeat(300) }, x => { x.rows[0].score = { ai: '1' } }, x => { x.verdict = {} }, x => { x.rows.push(x.rows[0]) }, x => { delete x.closed }]) assert.equal(broken(f), false)
  assert.equal(usableContest(null), false)
})
