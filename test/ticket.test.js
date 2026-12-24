import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { test } from 'node:test'
import { chosen, mark, pictureName, share } from '../lib/share.js'
import { homePage } from '../lib/page.js'
import { costs } from '../lib/strategies.js'
import { lead, say, ticket } from '../site/parts/ticket-logic.js'
import { marbles } from '../site/3d/luck.js'
import worker from '../worker/index.js'

const read = async path => JSON.parse(await readFile(new URL(`../${path}`, import.meta.url), 'utf8'))
const [results, board, contest, saved] = await Promise.all(['data/results.json', 'data/scoreboard.json', 'data/contest.json', 'site/tickets/index.json'].map(read))
const site = { name: 'Test', url: 'https://example.com', repo: '' }
const stateOf = (id, c = 'real') => ({ mix: id.replace('-x', ''), exit: id.endsWith('-x'), costs: c })
/** Pictures made from exactly these results. */
const fresh = r => ({ month: r.through, marks: Object.fromEntries(r.strategies.map(s => [s.id, mark(ticket(r, stateOf(s.id)))])) })
const meta = (html, name) => html.match(new RegExp(`<meta property="og:${name}" content="([^"]*)">`))?.[1]

test('every ticket tells the truth', () => {
  for (const s of results.strategies) for (const c of Object.keys(costs)) {
    const r = s.costs[c], t = ticket(results, stateOf(s.id, c))
    assert.equal(t.list.length, marbles); assert.equal(t.list.filter(m => m.beat).length, Math.round(r.chance * marbles))
    if (t.share === '>99%') assert.ok(r.chance > 0.99); else if (t.share === '<1%') assert.ok(r.chance < 0.01); else assert.equal(t.share, `${Math.round(r.chance * 100)}%`)
    assert.equal(/ahead of the market$/.test(t.lead), r.lead >= 0); assert.equal(t.verdict === 'Behind the market', r.verdict === 'behind')
    assert.match(say(t), /Not advice\.$/); assert.doesNotMatch(JSON.stringify(t), /NaN|undefined|null|Infinity/)
  }
  assert.equal(lead(0.83), '0.8 points a year ahead of the market'); assert.equal(lead(-1.41), '1.4 points a year behind the market')
  assert.equal(lead(-0.01), 'Less than 0.1 points a year behind the market')
})

test('only our own choices count in a shared address', () => {
  assert.deepEqual(chosen('?mix=cp'), { mix: 'cp', exit: false, costs: 'real' })
  assert.deepEqual(chosen('?utm_source=x&mix=pc&exit=1&costs=low'), { mix: 'cp', exit: true, costs: 'low' })
  for (const bad of ['', '?', '?mix=', '?mix=zz', '?mix=rr', '?mix=rcpqr', '?mix=r&mix=c', '?mix=<script>', '?mix=r&exit=2', '?mix=r&costs=free', '?mix=r&costs=toString', '?mix=R', '?mix=r%0a', '?exit=1']) {
    assert.equal(chosen(bad), null, bad); assert.equal(share(site, results, bad, fresh(results)), null)
  }
})

test('a link preview never shows an old picture', () => {
  const pictures = fresh(results), of = (r, q, p = pictures) => share(site, r, q, p)
  for (const s of results.strategies) {
    const x = of(results, `?mix=${s.id.replace('-x', '&exit=1')}`)
    assert.equal(x.image, `https://example.com/tickets/${s.id}-${results.through}.jpg`); assert.equal(x.url, `https://example.com/?mix=${s.id.replace('-x', '&exit=1')}`)
    assert.doesNotMatch(Object.values(x).join(), /["<>]|undefined|NaN/)
  }
  assert.equal(of({ ...results, through: results.through + 1 }, '?mix=cp').image, null, 'another month')
  const moved = structuredClone(results); moved.strategies.find(s => s.id === 'cp').costs.real.lead += 0.2
  assert.equal(of(moved, '?mix=cp').image, null, 'same month, other numbers'); assert.ok(of(moved, '?mix=c').image)
  assert.equal(of(results, '?mix=cp&costs=low').image, null, 'the pictures use the real costs'); assert.match(of(results, '?mix=cp&costs=low').description, /With 0\.1% trading costs/)
  for (const none of [null, {}, { month: results.through }]) assert.equal(of(results, '?mix=cp', none).image, null)
})

test('the page shows the ticket to other apps, and the usual picture otherwise', () => {
  const page = (q, p = fresh(results)) => homePage(site, results, board, contest, share(site, results, q, p))
  const usual = page(''), mine = page('?mix=cp')
  assert.equal(meta(usual, 'image'), 'https://example.com/og.png'); assert.equal(meta(usual, 'url'), 'https://example.com/')
  assert.equal(usual, homePage(site, results, board, contest)); assert.equal(page('?mix=%22%3E%3Cscript%3Ealert(1)'), usual)
  assert.equal(meta(mine, 'image'), `https://example.com/tickets/cp-${results.through}.jpg`); assert.match(meta(mine, 'title'), /^Cheap \+ profitable: /); assert.match(meta(mine, 'description'), /Luck did as well .* of the time\..*Not advice\.$/)
  assert.equal(meta(page('?mix=cp', { ...fresh(results), month: 196307 }), 'image'), 'https://example.com/og.png')
  assert.match(mine, /<link rel="canonical" href="https:\/\/example\.com\/">/)
})

test('the saved pictures are complete, small and named after their month', async () => {
  const folder = new URL('../site/tickets/', import.meta.url), files = (await readdir(folder)).filter(f => f !== 'index.json')
  assert.deepEqual(files.sort(), results.strategies.map(s => pictureName(s.id, saved.month)).sort())
  for (const name of files) {
    const b = await readFile(new URL(name, folder)); assert.ok(b.length < 60_000, `${name}: ${b.length} bytes`); assert.equal(b.readUInt16BE(0), 0xffd8)
    let at = 2; while (![0xc0, 0xc2].includes(b[at + 1])) at += 2 + b.readUInt16BE(at + 2)
    assert.deepEqual([b.readUInt16BE(at + 7), b.readUInt16BE(at + 5)], [1200, 630], name)
  }
})

test('the Worker answers a shared address with its ticket', async () => {
  const real = globalThis.fetch, quiet = console.error; globalThis.fetch = async () => { throw Error('offline') }; console.error = () => {}
  try {
    const get = async q => (await worker.fetch(new Request(`https://x.test/${q}`), {})).text(), config = await read('site/config.json')
    for (const q of ['?mix=rcp', '?mix=q&exit=1', '?mix=rcp&costs=low', '?mix=evil"><b>', '']) {
      const html = await get(q), want = share(config, results, q, saved)
      assert.equal(meta(html, 'image'), want?.image ?? `${config.url}/og.png`, q); assert.equal(meta(html, 'title'), want?.title ?? html.match(/<title>(.*?)<\/title>/)[1]); assert.doesNotMatch(html, /evil/)
    }
  } finally { globalThis.fetch = real; console.error = quiet }
})
