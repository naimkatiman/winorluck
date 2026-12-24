import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { homePage } from '../lib/page.js'
import { calendar, dayName, dayOf, door, plus, reminder, side, upcoming, waiting } from '../site/parts/vault-logic.js'

const read = p => JSON.parse(readFileSync(new URL(`../data/${p}.json`, import.meta.url), 'utf8'))
const results = read('results'), contest = read('contest'), site = { name: 'Test', url: 'https://example.com', repo: 'https://example.com/repo' }
// Made-up boards: they are only for these tests.
const made = n => ({ locked: '2026-12-23', first: 202701, costs: 'real', strategies: ['rcp', 'rcpq'], rows: Array.from({ length: n }, (_, i) => ({ month: plus(202701, i), recorded: '2027-03-19', rcp: [1.2, -0.4, 0][i % 3], rcpq: [-0.7, 0.3][i % 2] })) })
const day = text => dayOf(new Date(`${text}T12:00:00`)), says = (n, date) => { const w = waiting(made(n), day(date)); return `${w.days} ${w.unit} ${w.text}` }

test('the count is right before, during and after the first month', () => {
  assert.equal(says(0, '2026-12-24'), '8 days until January 2027, the first month that counts. Its result should appear around March 2027.')
  assert.match(says(0, '2026-12-31'), /^1 day until January 2027/)
  assert.equal(says(0, '2027-01-01'), '59 days until March 2027. The first result, for January 2027, should appear around then.')
  assert.match(says(0, '2027-02-28'), /^1 day until March 2027/)
  assert.equal(says(0, '2027-03-01'), '68 days since we locked it. The first result, for January 2027, should appear around now.')
  assert.match(says(0, '2027-03-31'), /should appear around now/); assert.match(says(0, '2027-04-01'), /is not in yet/)
})

test('next to the clock the days are not said again, and the clock starts one day away', () => {
  for (const [n, date, before] of [[0, '2026-12-24', 9], [0, '2027-01-01', 60], [0, '2027-03-01', 67], [1, '2027-03-20', 13]]) {
    const w = waiting(made(n), day(date)); assert.equal(w.before, before); assert.doesNotMatch(w.rest, /\bdays?\b|undefined/); assert.match(w.rest, /^(The|January 2027 is)/)
  }
})

test('after a score it counts to the next one', () => {
  assert.equal(says(1, '2027-03-20'), '12 days until April 2027. The next result, for February 2027, should appear around then.')
  assert.match(says(1, '2027-04-10'), /^108 days since we locked it\. The next result, for February 2027, should appear around now/)
  assert.match(says(11, '2028-01-20'), /^12 days until February 2028\. The next result, for December 2027/)
  assert.equal(upcoming(made(12)), 202801)
  for (let n = 0; n < 60; n++) for (const d of ['2026-12-24', '2027-01-31', '2028-02-29', '2031-12-31']) { const w = waiting(made(n), day(d)); assert.ok(w.days >= 0 && Number.isInteger(w.days)); assert.doesNotMatch(w.text + w.label, /undefined|NaN/) }
})

test('summer time does not change the count', () => {
  assert.equal(day('2027-03-29') - day('2027-03-27'), 2); assert.equal(dayOf(new Date(2027, 2, 28, 23, 59)) - dayOf(new Date(2027, 2, 28, 0, 1)), 0)
})

test('the reminder is a valid calendar file for a day to come', () => {
  const text = calendar(made(0), day('2026-12-24'), 'https://example.com/#scoreboard', new Date('2026-12-24T01:02:03.456Z'))
  assert.match(text, /^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n/); assert.match(text, /\r\nDTSTART;VALUE=DATE:20270331\r\nDTEND;VALUE=DATE:20270401\r\n/); assert.match(text, /DTSTAMP:20261224T010203Z/); assert.ok(text.endsWith('END:VCALENDAR\r\n'))
  assert.ok(text.split('\r\n').every(l => l.length <= 75)); assert.doesNotMatch(text.replaceAll('\r\n', ''), /[\r\n]/)
  assert.match(text.replaceAll('\r\n ', ''), /should appear around March 2027\.\\nhttps:\/\/example\.com\/#scoreboard/)
  assert.equal(dayName(reminder(made(0), day('2027-03-20'))), '31 March 2027')
  assert.equal(dayName(reminder(made(0), day('2027-03-30'))), '30 April 2027') // never today or in the past
  assert.equal(dayName(reminder(made(1), day('2027-03-20'))), '30 April 2027')
})

test('the door shows every score in its own month, two years at a time', () => {
  assert.equal(door(made(0)).filter(m => m.scores).length, 0); assert.deepEqual(door(made(0))[0], { month: 202701, scores: null, next: true })
  const two = door(made(2)); assert.deepEqual(two[1].scores, [-0.4, 0.3]); assert.ok(two[2].next)
  assert.ok(door(made(24)).every(m => m.scores)); assert.equal(door(made(25))[0].month, 202901); assert.equal(door(made(25)).filter(m => m.scores).length, 1)
  assert.deepEqual([0.1, -0.1, 0].map(side), ['ahead', 'behind', 'same'])
})

test('the page is right with 0, 1 and many scored months', () => {
  const page = n => homePage(site, results, made(n), contest).match(/<section id="scoreboard"[\s\S]*?<\/section>/)[0]
  const none = page(0); assert.match(none, /Nobody knows the score yet/); assert.match(none, /The first month to count is January 2027\. Its result should appear around March 2027\./); assert.equal(none.match(/No scores yet/g).length, 2); assert.doesNotMatch(none, /Ahead in|<table|class="(ahead|behind) ?"\/>/)
  assert.match(none, /Past results are easy to pick after the fact/); assert.match(none, /win or lose, and a score is never changed/)
  const one = page(1); assert.match(one, /Ahead in 1 of 1 month</); assert.match(one, /Ahead in 0 of 1 month</); assert.match(one, /The next result, for February 2027, should appear around April 2027/)
  const many = page(30); assert.match(many, /Ahead in 10 of 30 months/); assert.match(many, /10 the same\./); assert.equal(many.match(/<th scope="row">/g).length, 30); assert.match(many, /<th scope="row">June 2029<\/th>/)
  for (const p of [none, one, many]) assert.doesNotMatch(p, /undefined|NaN|null/)
})

test('an open choice in the contest never reaches the page', () => {
  const row = (month, score) => ({ month, decided: '2027-01-20', facts: { above: false }, votes: ['HALF', 'HALF', 'HALF'], partial: null, ai: 'HALF', rule: 'HALF', reason: 'SECRET"><script>', model: 'm', spent: 0, score })
  const part = rows => homePage(site, results, made(0), { ...contest, rows }).match(/<section id="contest"[\s\S]*?<\/section>/)[0]
  assert.doesNotMatch(part([row(202702, null)]), /HALF|SECRET|FULL/)
  const scored = part([row(202702, { ai: 1.5, rule: 0 }), row(202703, null)]); assert.doesNotMatch(scored, /HALF|<script>/); assert.match(scored, /SECRET&#34;&#62;&#60;script/)
  assert.doesNotMatch(homePage(site, results, made(0), contest), /id="contest"|data-station="duel"/)
})
