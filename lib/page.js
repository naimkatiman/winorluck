// The web page as text. The build uses it for the static copy, and the Worker to show the latest results.
import * as view from '../site/view.js'
import { costs, ideas as rules } from './strategies.js'
import { html as rideHTML } from './sections/ride.js'
import { html as guessHTML } from './sections/guess.js'
import { html as answerHTML } from './sections/answer.js'
import { html as vaultHTML } from './sections/vault.js'
import * as field from './sections/field.js'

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

export function homePage(site, results, board, contest) {
const s = view.start, since = Math.floor(results.publicSince / 100), through = view.monthName(results.through)
const years = Math.floor((results.through - results.from) / 100)
const summary = `30 strategies built from four well-known ideas, tested on ${years} years of US stock returns after trading costs. See which won, and which could be luck.`


return `${head(site, `${site.name}: which stock strategies really beat the market?`, summary, '/')}
<script type="module" src="/app.js"></script></head><body>
<canvas id="world" aria-hidden="true"></canvas>
<a class="skip" href="#verdict">Skip to the result</a><main>
<section class="hero" id="try" data-station="machine">
<header><a class="brand" href="/">${site.name}</a><button type="button" class="ear" id="sound" aria-pressed="false" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path class="box" d="M4 9.3v5.4c0 .5.4.8.8.8h2.9l4.5 3.6c.6.5 1.4.1 1.4-.7V5.6c0-.8-.8-1.2-1.4-.7L7.7 8.5H4.8c-.4 0-.8.3-.8.8z"/><path class="wave" d="M16.6 9.2a4.2 4.2 0 0 1 0 5.6M18.9 6.7a7.6 7.6 0 0 1 0 10.6"/><path class="cut" d="m16.6 9.6 4.8 4.8m0-4.8-4.8 4.8"/></svg><span>Sound</span></button><button type="button" class="menu" popovertarget="menu" aria-label="Menu"><i></i></button><nav aria-label="Main" id="menu" popover><a href="#ride">The ride</a><a href="#guess">Guess</a><a href="#all">All 30</a><a href="#best">The answer</a><a href="#scoreboard">Scoreboard</a><a href="#how">How</a></nav></header>
<div class="play"><div class="say"><h1>Skill, or just luck?</h1>
<p>Pick a stock strategy. Can luck do as well?</p></div>
<div id="stage" data-stage="machine"><div id="poster"></div></div>
<form id="picker" autocomplete="off"><fieldset class="buy"><legend>Buy stocks that are…</legend><div class="ideas">${Object.values(view.ideas).map(x => `<label class="k-${x.letter}"><input type="checkbox" name="idea" value="${x.letter}"${s.mix.includes(x.letter) ? ' checked' : ''}><span><b>${x.name}</b><small>${x.text}</small></span></label>`).join('')}</div></fieldset>
<details class="more"${s.exit || s.costs !== 'real' ? ' open' : ''}><summary>Safety exit and trading costs</summary><div><label class="exit"><input type="checkbox" id="exit"><span><b>Safety exit</b><small>Cash when the market dips</small></span></label>
<fieldset><legend>Trading costs</legend><div class="cost">${Object.keys(costs).map(k => `<label><input type="radio" name="costs" value="${k}"${k === s.costs ? ' checked' : ''}>${view.costNames[k]}</label>`).join('')}</div></fieldset></div></details>
<button type="submit" id="pull">Pull the lever</button><p id="hint" role="status"></p></form>
<div id="verdict" aria-live="polite" tabindex="-1">${view.verdictHTML(results, s)}</div></div></section>

${rideHTML({ site, results, board, contest, s, view })}

${guessHTML({ site, results, board, contest, s, view })}

${field.html({ site, results, board, contest, s, view })}

${answerHTML({ site, results, board, contest, s, view })}

${vaultHTML({ site, results, board, contest, s, view })}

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
