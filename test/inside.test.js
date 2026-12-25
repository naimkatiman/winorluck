import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import { test } from 'node:test'
import { homePage } from '../lib/page.js'

const read = async f => JSON.parse(await readFile(new URL(`../data/${f}.json`, import.meta.url), 'utf8'))
const [results, board, contest] = await Promise.all(['results', 'scoreboard', 'contest'].map(read))
const page = homePage({ name: 'Test', url: 'https://example.com', repo: 'https://example.com/code' }, results, board, contest), how = page.slice(page.indexOf('<section id="how"'))

test('the full wording stays on the page', () => {
  const print = how.slice(how.indexOf('<details>'), how.indexOf('</details>')).replace(/<[^>]+>/g, '')
  for (const line of ['larger than the median company on the New York Stock Exchange', 'top 30% by New York Stock Exchange cut-offs', 'also in the steadiest fifth of the whole market', 'Bigger companies get more money.', 'rebalanced every month', 'A cheap index fund comes very close.',
    'One study puts it at 1% or more from 1953 to 1975, when commissions were fixed, and below 0.5% since 1991. The exact steps after 1975 are our estimates.', '25% of the rising stocks, 3% of the cheap stocks, 3% of the profitable stocks and 15% of the calm stocks are replaced', 'the 30 here, or the 24 extra rules', 'in 5% of those histories or fewer', 'Why 1994?',
    'Nobody earned these exact returns.', 'Nobody could trade that cheaply then.', 'cheap and rising by 1993, calm in 2006, profitable in 2013', 'smaller than about 2 points a year', 'Tax, inflation and fund fees are not included.', 'which includes companies that later failed', 'runs one to two months behind', 'statistics and charts only', 'have no part in this site', 'You can check every step in the code.']) assert.ok(print.includes(line), line)
})

test('every part has a real button and its own card, and the links stay in view', () => {
  const buttons = [...how.matchAll(/<button type="button" aria-expanded="false" aria-controls="([^"]+)">/g)].map(m => m[1])
  assert.equal(buttons.length, 8); for (const id of buttons) assert.ok(how.includes(`id="${id}"`), id)
  assert.equal((how.slice(how.indexOf('class="i-links"'), how.indexOf('</section>')).match(/<a /g) ?? []).length, 3)
  assert.doesNotMatch(how, /undefined|NaN|null/)
})

test('the extra parts stay a small download', async () => assert.ok((await stat(new URL('../site/3d/models/inside.glb', import.meta.url))).size < 300_000))
