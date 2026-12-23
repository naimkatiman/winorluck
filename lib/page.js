// The web page as text. The build uses it for the static copy, and the Worker to show the latest results.
import * as view from '../site/view.js'
import { average, costs, ideas as rules } from './strategies.js'
import more from '../data/rules.json' with { type: 'json' }

export const policy = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
export const headers = {
  'Content-Security-Policy': policy,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
}

const head = (site, title, description, path) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><meta name="description" content="${description}">
<link rel="canonical" href="${site.url}${path}"><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><meta property="og:type" content="website"><meta property="og:url" content="${site.url}${path}"><meta property="og:image" content="${site.url}/og.png"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#62bdec" media="(prefers-color-scheme:light)"><meta name="theme-color" content="#0f2c47" media="(prefers-color-scheme:dark)">
<link rel="preload" href="/fonts/outfit.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/style.css">`

// Three of the 24 extra rules, for the usual questions. All are in research/.
const shown = [
  ['THIRDS', 'Move partly to cash in downtrends', 'Smaller drops, but it earned less'],
  ['T10L', 'Borrow to buy more in uptrends', 'Paid for taking more risk. At equal risk, about the same'],
  ['REG', 'Hold less when the market gets rough', 'It earned much less']
]
const escape = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const drop = x => `−${Math.round(-x)}%`

function bestHTML(site) {
  const at = id => more.rules.find(x => x.id === id), partly = at('THIRDS')
  const rows = shown.map(([id, name, note]) => `<tr><th scope="row">${name}<small>${note}</small></th><td>${at(id).perYear.toFixed(1)}%</td><td>${drop(at(id).drop)}</td></tr>`).join('')
  return `<section class="band" id="best"><div class="split wide"><div><h2>So what is the best way to win?</h2>
<p><b>We found no proven way to beat the market.</b> The hard one to beat is the plainest: own all of it through one broad, cheap index fund, without borrowing. In 2025, <a href="https://investmentnews.com/equities/active-managers-stumble-again-in-2025-as-large-caps-dominate/265541">79% of US funds that pick big stocks</a> did worse than the S&amp;P 500. Even so, the market itself once lost half its value.</p>
<p>We also tested ${more.rules.length} rules for when to buy, sell, borrow or hold bonds, fixed before we saw the results. None passes the <a href="#how">luck test</a>.</p>
<p>Moving partly to cash in downtrends made the worst drop smaller, but it earned less. Since 2010 it earned about ${Math.round(-partly.lead2010)} points a year less.</p>
<p><a href="${site.repo}/tree/main/research#readme">See all ${more.rules.length} rules and results</a></p></div>
<div><table><thead><tr><th scope="col">July 1963 to ${view.monthName(more.through)}</th><th scope="col">Return a year</th><th scope="col">Worst drop</th></tr></thead><tbody>
<tr><th scope="row">Own the whole market<small>The one to beat</small></th><td>${more.market.perYear.toFixed(1)}%</td><td>${drop(more.market.drop)}</td></tr>${rows}</tbody></table>
<p class="small">The rules pay trading costs as they were at the time, whatever you picked above. The market row has no costs. Drops are between month-ends; inside a month they were deeper. The loan costs 1 point a year more than Treasury bills. At 3 points more, the lead halves. In a fall, a lender can force you to sell.</p></div></div></section>`
}

/**
 * Hidden until Gemini's first complete answer. Its words are shown as plain text only.
 * The page shows a choice only once its month is over and scored, so that nobody reads it as a tip.
 */
function contestHTML(site, contest) {
  const rows = contest?.rows ?? []
  if (!rows.length) return ''
  const scored = rows.filter(r => r.score), last = scored.at(-1), said = scored.findLast(r => r.reason), v = contest.verdict
  const months = n => `${n} ${n === 1 ? 'month' : 'months'}`
  const player = (key, name) => {
    const all = scored.map(r => r.score[key]), count = f => all.filter(f).length
    const tally = [[count(x => x > 0), 'ahead'], [count(x => x < 0), 'behind'], [count(x => x === 0), 'the same']].filter(([n]) => n).map(([n, t], i) => `${i ? n : months(n)} ${t}`).join(', ')
    return `<div><h3>${name}</h3>${last
      ? `<strong>${tally}</strong><p>Compared with always owning the market, over ${months(all.length)}. The monthly leads add up to ${view.signed(all.reduce((a, x) => a + x, 0))} points. In ${view.monthName(last.month)} it was ${last[key] === 'FULL' ? '100%' : 'half'} in the market.${key === 'ai' && !last.votes ? ' It gave no answer, so it kept its last position.' : ''}</p>`
      : `<strong>No scores yet</strong><p>Its choice for ${view.monthName(rows[0].month)} is locked. The result should appear about two months after that month ends.</p>`}</div>`
  }
  const status = v
    ? `After 60 months, Gemini earned ${Math.abs(v.overHold).toFixed(1)} points a year ${v.overHold < 0 ? 'less' : 'more'} than always owning the market. ${v.passed ? 'Its timing passed the test. About 1 in 20 players without any skill would pass too.' : 'Its timing did not pass the test. That doesn’t prove it has no skill.'}`
    : contest.closed ? `Closed after ${months(rows.length)}. ${escape(contest.closed)} The test needs 60 months, so there is no result.`
    : `Too early to tell. The one test comes after 60 months, and ${scored.length} ${scored.length === 1 ? 'is' : 'are'} scored so far.`
  return `<div class="lead contest" id="contest"><h2>Can Gemini beat doing nothing?</h2>
<p>Doing nothing means always owning the whole market. Once a month, Google’s Gemini 4 Hydrogen gets a few market figures and chooses: 100% in the market, or half in it and half in Treasury bills, which pay interest. A plain trend rule plays too. It goes to half when the market is below its ${average}-month average.</p>
<p>It is all paper money. Each move costs 0.25% of the money moved.</p><p><b>${status}</b></p></div>
<div class="board">${player('ai', 'Gemini 4 Hydrogen')}${player('rule', 'Plain trend rule')}</div>
<div class="said">${said ? `<p>Gemini’s reason for ${view.monthName(said.month)}: “${escape(said.reason)}” <span>It chose this ${said.votes.filter(x => x === said.ai).length} out of ${said.votes.length} times.</span></p>` : ''}
<p><a href="${site.repo}/blob/main/CONTEST.md">Read the contest rules</a>. This is an experiment, not advice.</p></div>`
}

export function homePage(site, results, board, contest) {
const s = view.start, since = Math.floor(results.publicSince / 100), through = view.monthName(results.through)
const each = results.strategies.map(x => x.costs.real), years = Math.floor((results.through - results.from) / 100)
const long = each.filter(r => ['won', 'unproven'].includes(r.verdict)).length, late = each.filter(r => r.recentLead > 0 && r.recentChance <= 0.05).length
const words = ['None', 'Only one', 'Two', 'Three', 'Four', 'Five']
const headline = `${words[long] ?? long} of 30 stock strategies clearly beat the market.${long ? ` Since ${since}, ${late ? `${late} ${late === 1 ? 'has' : 'have'}` : 'none has'}.` : ''}`
const summary = `30 strategies built from four well-known ideas, tested on ${years} years of US stock returns after trading costs. See which won, and which could be luck.`

const boardHTML = board.strategies.map(id => {
  const list = results.strategies.find(x => x.id === id).ideas, wins = board.rows.filter(r => r[id] > 0).length
  const total = board.rows.reduce((a, r) => a + r[id], 0)
  return `<div><h3>${view.mixName(list)}</h3>${board.rows.length
    ? `<strong>Ahead in ${wins} of ${board.rows.length} ${board.rows.length === 1 ? 'month' : 'months'}</strong><p>Monthly leads add up to ${view.signed(total)} points.</p><div class="dots" role="img" aria-label="${wins} months ahead, ${board.rows.length - wins} behind">${board.rows.map(r => `<i class="${r[id] > 0 ? 'w' : ''}" title="${view.monthName(r.month)}: ${view.signed(r[id])}"></i>`).join('')}</div>`
    : `<strong>No scores yet</strong><p>The first month to count is ${view.monthName(board.first)}. Its result should appear around March ${Math.floor(board.first / 100)}.</p>`}</div>`
}).join('')

return `${head(site, `${site.name}: which stock strategies really beat the market?`, summary, '/')}
<script type="module" src="/app.js"></script></head><body>
<a class="skip" href="#verdict">Skip to the result</a><main>
<section class="band sky" id="try">
<header><a class="brand" href="/">${site.name}</a><nav aria-label="Main"><a href="#all">All 30</a><a href="#best">The answer</a><a href="#scoreboard">Scoreboard</a><a href="#how">How</a><a href="${site.repo}">Code</a></nav></header>
<div class="top"><div class="intro"><h1>${headline}</h1>
<p>Mix four well-known ways to pick big US stocks. See how your mix did against owning the whole US market, after trading costs, from ${view.monthName(results.from)} to ${through}.</p>
<form id="picker" autocomplete="off"><fieldset><legend>Buy stocks that are…</legend><div class="ideas">${Object.values(view.ideas).map(x => `<label><input type="checkbox" name="idea" value="${x.letter}"${s.mix.includes(x.letter) ? ' checked' : ''}><span><b>${x.name}</b><small>${x.text}</small></span></label>`).join('')}</div></fieldset>
<label class="exit"><input type="checkbox" id="exit"><span><b>Safety exit</b><small>Move to cash when the market ends a month below its ${average}-month average</small></span></label>
<fieldset><legend>Trading costs</legend><div class="cost">${Object.keys(costs).map(k => `<label><input type="radio" name="costs" value="${k}"${k === s.costs ? ' checked' : ''}>${view.costNames[k]}</label>`).join('')}</div><p class="note">As they were: 1% a trade until 1975, 0.6% until 1990, then 0.25%.</p></fieldset>
<p id="hint" role="status"></p></form></div>
<div class="result"><div id="verdict" aria-live="polite" tabindex="-1">${view.verdictHTML(results, s)}</div>
<div><p class="caption"><b id="chart-name">${view.mixName(view.find(results, s).ideas)}</b> <span>Its money compared with the market’s</span></p><div id="chart">${view.chartHTML(results, s)}</div></div></div></div>
<dl id="figures">${view.figuresHTML(results, s)}</dl></section>

<section class="band"><div class="split"><div><h2>Lead over the market, by decade</h2><p>In percentage points a year, for the mix you picked. A strategy can win for 60 years and still lose for the ten you own it.</p></div><ol id="decades">${view.decadesHTML(results, s)}</ol></div></section>

<section class="band" id="all"><div class="lead"><h2>All 30 strategies</h2><p>Lead over the market in percentage points a year since 1963, at the trading cost you picked. Choose any row to see it above.</p></div>
<div class="lists"><div><h3>Always invested</h3><ol id="rank">${view.rankingHTML(results, s, false)}</ol></div><div><h3>With the safety exit</h3><ol id="rank-exit">${view.rankingHTML(results, s, true)}</ol></div></div></section>

${bestHTML(site)}

<section class="band sky" id="scoreboard"><div class="lead"><h2>The live scoreboard</h2><p>Past results are easy to pick after the fact. So we fixed two mixes on ${Number(board.locked.slice(8))} ${view.monthName(Number(board.locked.slice(0, 4) + board.locked.slice(5, 7)))}: the one that does best in the luck test at today’s trading costs, and all four ideas together. Every month from ${view.monthName(board.first)} is scored against the market, win or lose, and a score is never changed.</p></div><div class="board">${boardHTML}</div>${contestHTML(site, contest)}</section>

<section class="band" id="how"><div class="how">
<div><h2>How it works</h2><ul>
<li><b>The stocks.</b> Each idea buys big US companies: larger than the median company on the New York Stock Exchange. From these, rising, cheap and profitable take the companies that rank in the top 30% by New York Stock Exchange cut-offs. Calm takes the largest companies that are also in the steadiest fifth of the whole market. Bigger companies get more money.</li>
<li><b>The mix.</b> Money is split equally between the ideas you pick and rebalanced every month.</li>
<li><b>The market.</b> All US companies in the same data, weighted by size, with dividends and no costs. A cheap index fund comes very close.</li>
<li><b>Trading costs.</b> The percentage is charged on every buy and every sale. <a href="https://business.columbia.edu/sites/default/files-efs/pubfiles/4048/A%20century%20of%20Market%20Liquidity%20and%20Trading%20Costs.pdf">One study</a> puts it at 1% or more from 1953 to 1975, when commissions were fixed, and below 0.5% since 1991. The exact steps after 1975 are our estimates. We also estimate that each month ${rules.map(x => `${Math.round(x.turnover * 100)}% of the ${x.id} stocks`).join(', ').replace(/, ([^,]*)$/, ' and $1')} are replaced.</li>
<li><b>The luck test.</b> We reshuffle history 10,000 times as if no strategy had an edge, and look at the best of all the strategies tested together each time: the 30 here, or the 24 extra rules. A strategy passes if luck does as well in 5% of those histories or fewer.</li>
<li><b>Why ${since}?</b> By then the studies behind “rising” and “cheap” were published, so anyone could use them.</li></ul></div>
<div><h2>What this can’t tell you</h2><ul>
<li><b>The future.</b> These are calculations on past data. Nobody earned these exact returns.</li>
<li><b>Costs decide a lot.</b> Rising + cheap + profitable passes the long test if you charge today’s 0.25% all the way back to 1963. Nobody could trade that cheaply then.</li>
<li><b>These ideas are famous because they worked in this data.</b> Researchers tried many others. That flatters all four, most of all before they were published: cheap and rising by 1993, calm in 2006, profitable in 2013.</li>
<li><b>Small edges.</b> “Could be luck” means we can’t tell. In the years since ${since}, the test often misses a true edge smaller than about 2 points a year.</li>
<li><b>Tax, inflation and fund fees are not included.</b></li></ul>
<h3>Where the data comes from</h3><p>The returns come from the <a href="https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html">Kenneth R. French Data Library</a>, which includes companies that later failed. It is updated about once a month and runs one to two months behind. This site publishes statistics and charts only. The library’s authors have no part in this site.</p>
<p>You can check every step in <a href="${site.repo}">the code</a>.</p></div></div></section>
</main>
<footer class="band"><p>For learning only. This is not investment advice and not an offer to buy or sell anything. You can lose money in stocks.</p><p>Data through ${through}</p></footer>
</body></html>
`
}

export const lostPage = site => `${head(site, `Page not found | ${site.name}`, 'This page does not exist.', '/')}<meta name="robots" content="noindex"></head><body><main><section class="band sky" style="min-height:100vh"><header><a class="brand" href="/">${site.name}</a></header><div class="intro"><h1>This page doesn’t exist.</h1><p><a href="/">See the 30 strategies</a></p></div></section></main></body></html>\n`
