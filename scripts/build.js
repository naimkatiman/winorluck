// Builds the website in dist/ from data/ and site/. No packages needed.
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import * as view from '../site/view.js'
import { average, costs, ideas as rules } from '../lib/strategies.js'

const root = new URL('../', import.meta.url), dist = new URL('dist/', root)
const read = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'))
const [site, results, board] = await Promise.all(['site/config.json', 'data/results.json', 'data/scoreboard.json'].map(read))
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
    ? `<strong>Ahead in ${wins} of ${board.rows.length} months</strong><p>Monthly leads add up to ${view.signed(total)} points.</p><div class="dots" role="img" aria-label="${wins} months ahead, ${board.rows.length - wins} behind">${board.rows.map(r => `<i class="${r[id] > 0 ? 'w' : ''}" title="${view.monthName(r.month)}: ${view.signed(r[id])}"></i>`).join('')}</div>`
    : `<strong>No scores yet</strong><p>The first month to count is ${view.monthName(board.first)}. Its result should appear around March ${Math.floor(board.first / 100)}.</p>`}</div>`
}).join('')

const head = (title, description, path) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><meta name="description" content="${description}">
<link rel="canonical" href="${site.url}${path}"><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><meta property="og:type" content="website"><meta property="og:url" content="${site.url}${path}"><meta property="og:image" content="${site.url}/og.png"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#62bdec" media="(prefers-color-scheme:light)"><meta name="theme-color" content="#0f2c47" media="(prefers-color-scheme:dark)">
<link rel="preload" href="/fonts/outfit.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/style.css">`

const page = `${head(`${site.name}: which stock strategies really beat the market?`, summary, '/')}
<script type="module" src="/app.js"></script></head><body>
<section class="band sky" id="try">
<header><a class="brand" href="/">${site.name}</a><nav aria-label="Main"><a href="#all">All 30</a><a href="#scoreboard">Scoreboard</a><a href="#how">How it works</a><a href="${site.repo}">Code</a></nav></header>
<div class="top"><div class="intro"><h1>${headline}</h1>
<p>Mix four well-known ways to pick big US stocks. See how your mix did against owning the whole US market, after trading costs, from ${view.monthName(results.from)} to ${through}.</p>
<form id="picker" autocomplete="off"><fieldset><legend>Buy stocks that are…</legend><div class="ideas">${Object.values(view.ideas).map(x => `<label><input type="checkbox" name="idea" value="${x.letter}"${s.mix.includes(x.letter) ? ' checked' : ''}><span><b>${x.name}</b><small>${x.text}</small></span></label>`).join('')}</div></fieldset>
<label class="exit"><input type="checkbox" id="exit"><span><b>Safety exit</b><small>Move to cash when the market ends a month below its ${average}-month average</small></span></label>
<fieldset><legend>Trading costs</legend><div class="cost">${Object.keys(costs).map(k => `<label><input type="radio" name="costs" value="${k}"${k === s.costs ? ' checked' : ''}>${view.costNames[k]}</label>`).join('')}</div><p class="note">As they were: 1% a trade until 1975, 0.6% until 1990, then 0.25%.</p></fieldset>
<p id="hint" role="status"></p></form></div>
<div class="result"><div id="verdict" aria-live="polite">${view.verdictHTML(results, s)}</div>
<div><p class="caption"><b id="chart-name">${view.mixName(view.find(results, s).ideas)}</b> <span>Its money compared with the market’s</span></p><div id="chart">${view.chartHTML(results, s)}</div></div></div></div>
<dl id="figures">${view.figuresHTML(results, s)}</dl></section>

<section class="band"><div class="split"><div><h2>Lead over the market, by decade</h2><p>In percentage points a year, for the mix you picked. A strategy can win for 60 years and still lose for the ten you own it.</p></div><ol id="decades">${view.decadesHTML(results, s)}</ol></div></section>

<section class="band" id="all"><div class="lead"><h2>All 30 strategies</h2><p>Lead over the market in percentage points a year since 1963, at the trading cost you picked. Choose any row to see it above.</p></div>
<div class="lists"><div><h3>Always invested</h3><ol id="rank">${view.rankingHTML(results, s, false)}</ol></div><div><h3>With the safety exit</h3><ol id="rank-exit">${view.rankingHTML(results, s, true)}</ol></div></div></section>

<section class="band sky" id="scoreboard"><div class="lead"><h2>The live scoreboard</h2><p>Past results are easy to pick after the fact. So we fixed two mixes on ${Number(board.locked.slice(8))} ${view.monthName(Number(board.locked.slice(0, 4) + board.locked.slice(5, 7)))}: the one that does best in the luck test at today’s trading costs, and all four ideas together. Every month from ${view.monthName(board.first)} is scored against the market, win or lose, and a score is never changed.</p></div><div class="board">${boardHTML}</div></section>

<section class="band" id="how"><div class="how">
<div><h2>How it works</h2><ul>
<li><b>The stocks.</b> Each idea buys big US companies: larger than the median company on the New York Stock Exchange. From these, rising, cheap and profitable take the companies that rank in the top 30% by New York Stock Exchange cut-offs. Calm takes the largest companies that are also in the steadiest fifth of the whole market. Bigger companies get more money.</li>
<li><b>The mix.</b> Money is split equally between the ideas you pick and rebalanced every month.</li>
<li><b>The market.</b> All US companies in the same data, weighted by size, with dividends and no costs. A cheap index fund comes very close.</li>
<li><b>Trading costs.</b> The percentage is charged on every buy and every sale. <a href="https://business.columbia.edu/sites/default/files-efs/pubfiles/4048/A%20century%20of%20Market%20Liquidity%20and%20Trading%20Costs.pdf">One study</a> puts it at 1% or more from 1953 to 1975, when commissions were fixed, and below 0.5% since 1991. The exact steps after 1975 are our estimates. We also estimate that each month ${rules.map(x => `${Math.round(x.turnover * 100)}% of the ${x.id} stocks`).join(', ').replace(/, ([^,]*)$/, ' and $1')} are replaced.</li>
<li><b>The luck test.</b> We reshuffle history 10,000 times as if no strategy had an edge, and look at the best of the 30 each time. A strategy passes if luck does as well in 5% of those histories or fewer.</li>
<li><b>Why ${since}?</b> By then the studies behind “rising” and “cheap” were published, so anyone could use them.</li></ul></div>
<div><h2>What this can’t tell you</h2><ul>
<li><b>The future.</b> These are calculations on past data. Nobody earned these exact returns.</li>
<li><b>Costs decide a lot.</b> Rising + cheap + profitable passes the long test if you charge today’s 0.25% all the way back to 1963. Nobody could trade that cheaply then.</li>
<li><b>These ideas are famous because they worked in this data.</b> Researchers tried many others. That flatters all four, most of all before they were published: cheap and rising by 1993, calm in 2006, profitable in 2013.</li>
<li><b>Small edges.</b> “Could be luck” means we can’t tell. In the years since ${since}, the test often misses a true edge smaller than about 2 points a year.</li>
<li><b>Tax, inflation and fund fees are not included.</b></li></ul>
<h3>Where the data comes from</h3><p>The returns come from the <a href="https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html">Kenneth R. French Data Library</a>, which includes companies that later failed. It is updated about once a month and runs one to two months behind. This site publishes statistics and charts only. The library’s authors have no part in this site.</p>
<p>You can check every step in <a href="${site.repo}">the code</a>.</p></div></div></section>

<footer class="band"><p>For learning only. This is not investment advice and not an offer to buy or sell anything. You can lose money in stocks. This project is not connected with stockwin.win.</p><p>Data through ${through}</p></footer>
</body></html>
`
const lost = `${head(`Page not found | ${site.name}`, summary, '/')}<meta name="robots" content="noindex"></head><body><section class="band sky" style="min-height:100vh"><header><a class="brand" href="/">${site.name}</a></header><div class="intro"><h1>This page doesn’t exist.</h1><p><a href="/">See the 30 strategies</a></p></div></section></body></html>\n`

await rm(dist, { recursive: true, force: true })
await mkdir(dist, { recursive: true })
const put = (name, text) => writeFile(new URL(name, dist), text)
await Promise.all([
  put('index.html', page), put('404.html', lost), put('results.json', JSON.stringify(results)), put('scoreboard.json', JSON.stringify(board)),
  put('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${site.url}/sitemap.xml\n`),
  put('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${site.url}/</loc></url></urlset>\n`),
  put('_headers', `/*
  Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
/fonts/*
  Cache-Control: public, max-age=31536000, immutable
`),
  ...['app.js', 'view.js', 'style.css', 'favicon.svg', 'og.png', 'fonts'].map(f => cp(new URL(`site/${f}`, root), new URL(f, dist), { recursive: true }))
])
console.log(`Built dist/: "${headline}"`)
