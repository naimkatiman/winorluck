import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import * as pick from '../site/parts/pick-logic.js'
import { homePage } from '../lib/page.js'
import { score } from '../lib/results.js'
import { usable } from '../lib/usable.js'
import { mixes, strategyId } from '../lib/strategies.js'

const [results, saved, contest] = await Promise.all(['results', 'scoreboard', 'contest'].map(async f => JSON.parse(await readFile(new URL(`../data/${f}.json`, import.meta.url), 'utf8'))))
const board = { ...saved, rows: [], all: [] }, near = (a, b, d = 1e-9) => assert.ok(Math.abs(a - b) < d, `${a} is not ${b}`)
const market = [0.01, 0.02, -0.03, 0.01], cheap = [0.05, 0.03, -0.01, -0.02]
const data = (n = 4) => ({ months: [202612, 202701, 202702, 202703].slice(0, n), market: market.slice(0, n), cash: Array(n).fill(0.002), history: Array(12).fill(0.01),
  ideas: Object.fromEntries(['rising', 'cheap', 'profitable', 'calm'].map(k => [k, (k === 'cheap' ? cheap : market).slice(0, n)])) })
const cost = 2 * 0.03 * 0.0025 // what "cheap" pays a month

test('a mix locked in December shows its January score, equal to a hand calculation', () => {
  const january = score(board, data(2), '2027-03-05'), html = pick.pickHTML(january, { id: 'c', date: '2026-12-24' }, true)
  assert.deepEqual(january.all.map(r => r.month), [202701])
  const hand = ((1.03 - cost) / 1.02 - 1) * 100
  near(pick.since(january, 'c', 202701).ahead, hand, 0.06)
  assert.match(html, /1\.0% ahead of the market/); assert.match(html, /January 2027/); assert.match(html, /mostly luck/)
})

test('a later lock counts only its own months', () => {
  const all = score(board, data(), '2027-05-05')
  assert.equal(pick.firstMonth('2027-01-31', board), 202702); assert.equal(pick.firstMonth('2027-12-01', board), 202801); assert.equal(pick.firstMonth('2026-12-23', board), 202701)
  const now = pick.since(all, 'c', 202702)
  assert.deepEqual([now.months, now.last], [2, 202703])
  near(now.ahead, ((0.99 - cost) * (0.98 - cost) / (0.97 * 1.01) - 1) * 100, 0.12)
  assert.equal(pick.since(all, 'c', 202704), null)
  assert.match(pick.pickHTML(all, { id: 'c', date: '2027-03-09' }, true), /No scores yet.*April 2027.*June 2027/s)
})

test('saved months never change, and all 30 are followed', () => {
  const first = score(board, data(3), '2027-04-05'), changed = data(); changed.ideas.cheap = changed.ideas.cheap.map(x => x + 0.01)
  const second = score(first, changed, '2027-05-05')
  assert.deepEqual(second.all.slice(0, 2), first.all); assert.equal(second.all.length, 3)
  assert.deepEqual(Object.keys(second.all[0]).slice(1).sort(), [false, true].flatMap(x => mixes.map(m => strategyId(m, x))).sort())
  assert.ok(usable(results, second)); assert.ok(usable(results, { ...board, all: undefined }))
  assert.equal(usable(results, { ...second, all: [{ ...second.all[0], c: '<b>' }] }), false)
  assert.equal(usable(results, { ...second, all: [second.all[1], second.all[0]] }), false)
})

test('links carry the pick, and bad ones are ignored', () => {
  for (const id of ['r', 'rcpq-x', 'cq']) {
    const link = pick.pickLink({ id, date: '2027-01-02' })
    assert.deepEqual(pick.readPick(link, board, '2027-02-01'), { id, date: '2027-01-02' }); assert.ok(pick.isId(id))
  }
  for (const date of ['2027-02-30', '2027-13-01', '2026-12-22', '2027-02-02', '<b>', '']) assert.equal(pick.readPick(`?mix=c&locked=${date}`, board, '2027-02-01'), null, date)
  for (const id of ['', '-x', 'pr', 'z', 'c-y', '<b>', null, 5]) assert.equal(pick.isId(id), false)
})

test('the reminder is a valid calendar file', () => {
  const file = pick.calendar({ id: 'rcpq-x', date: '2026-12-24' }, board, 'https://winorluck.m-naim.workers.dev/?mix=rcpq&exit=1&locked=2026-12-24'), lines = file.split('\r\n')
  assert.ok(lines.every(l => Buffer.byteLength(l) <= 75)); assert.match(file, /DTSTART;VALUE=DATE:20270331/)
  assert.match(file.replaceAll('\r\n ', ''), /URL:https:\/\/winorluck\.m-naim\.workers\.dev\/\?mix=rcpq&exit=1&locked=2026-12-24\r\n/)
})

test('says when it is behind, level, or a repeated pick', () => {
  const row = { month: 202701, ...Object.fromEntries([false, true].flatMap(x => mixes.map(m => [strategyId(m, x), 0]))), c: -3 }, now = { ...board, all: [row] }
  assert.match(pick.pickHTML(now, { id: 'c', date: '2026-12-24', number: 3 }, true), /3\.0% behind the market.*pick number 3/s)
  assert.match(pick.pickHTML(now, { id: 'rcp', date: '2026-12-24' }, false), /The pick in this link.*Level with the market/s)
})

test('the page has a place for the pick, right after the scoreboard', () => {
  const page = homePage({ name: 'Test', url: 'https://example.com', repo: 'https://example.com/code' }, results, saved, contest)
  assert.match(page, /<section id="pick" hidden>/); assert.ok(page.indexOf('id="pick"') > page.indexOf('id="scoreboard"') && page.indexOf('id="pick"') < page.indexOf('id="how"'))
})
