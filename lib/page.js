// The web page as text. The build uses it for the static copy, and the Worker to show the latest results.
import * as view from '../site/view.js'
import { costs } from './strategies.js'
import { html as rideHTML } from './sections/ride.js'
import { html as guessHTML } from './sections/guess.js'
import { html as answerHTML } from './sections/answer.js'
import { html as vaultHTML } from './sections/vault.js'
import { html as pickHTML } from './sections/pick.js'
import { html as insideHTML } from './sections/inside.js'
import * as field from './sections/field.js'
import { html as endHTML } from './sections/end.js'

export const policy = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
export const headers = {
  'Content-Security-Policy': policy,
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()'
}

// `shared`: the strategy in a shared address, from share.js. The page itself keeps its own title and address.
export const head = (site, title, description, path, shared) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><meta name="description" content="${description}">
<link rel="canonical" href="${site.url}${path}"><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta property="og:title" content="${shared?.title ?? title}"><meta property="og:description" content="${shared?.description ?? description}"><meta property="og:type" content="website"><meta property="og:url" content="${shared?.url ?? site.url + path}"><meta property="og:image" content="${shared?.image ?? `${site.url}/og.png`}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">${shared?.alt ? `<meta property="og:image:alt" content="${shared.alt}">` : ''}<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#62bdec" media="(prefers-color-scheme:light)"><meta name="theme-color" content="#0f2c47" media="(prefers-color-scheme:dark)">
<link rel="preload" href="/fonts/outfit.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="/style.css">`

export function homePage(site, results, board, contest, shared) {
const s = view.start, since = Math.floor(results.publicSince / 100), through = view.monthName(results.through)
const years = Math.floor((results.through - results.from) / 100)
const summary = `30 strategies built from four well-known ideas, tested on ${years} years of US stock returns after trading costs. See which won, and which could be luck.`


return `${head(site, `${site.name}: which stock strategies really beat the market?`, summary, '/', shared)}
<script type="module" src="/app.js"></script></head><body>
<canvas id="world" aria-hidden="true"></canvas>
<a class="skip" href="#verdict">Skip to the result</a><main>
<section class="hero" id="try" data-station="machine">
<header><a class="brand" href="/">${site.name}</a><button type="button" class="ear" id="sound" aria-pressed="false" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path class="box" d="M4 9.3v5.4c0 .5.4.8.8.8h2.9l4.5 3.6c.6.5 1.4.1 1.4-.7V5.6c0-.8-.8-1.2-1.4-.7L7.7 8.5H4.8c-.4 0-.8.3-.8.8z"/><path class="wave" d="M16.6 9.2a4.2 4.2 0 0 1 0 5.6M18.9 6.7a7.6 7.6 0 0 1 0 10.6"/><path class="cut" d="m16.6 9.6 4.8 4.8m0-4.8-4.8 4.8"/></svg><span>Sound</span></button><button type="button" class="menu" popovertarget="menu" aria-label="Menu"><i></i></button><nav aria-label="Main" id="menu" popover><a href="#ride">The ride</a><a href="#guess">Guess</a><a href="#all">All 30</a><a href="#best">The answer</a><a href="#scoreboard">Scoreboard</a><a href="#how">How</a><a href="/check/">Test yours</a></nav></header>
<div class="play"><div class="say"><h1>Skill, or just luck?</h1>
<p>Pick a stock strategy. Can luck do as well?</p></div>
<div id="stage" data-stage="machine"><div id="poster"></div></div>
<form id="picker" autocomplete="off"><fieldset class="buy"><legend>Buy stocks that are…</legend><div class="ideas">${Object.values(view.ideas).map(x => `<label class="k-${x.letter}"><input type="checkbox" name="idea" value="${x.letter}"${s.mix.includes(x.letter) ? ' checked' : ''}><span><b>${x.name}</b><small>${x.text}</small></span></label>`).join('')}</div></fieldset>
<details class="more"${s.exit || s.costs !== 'real' ? ' open' : ''}><summary>Safety exit and trading costs</summary><div><label class="exit"><input type="checkbox" id="exit"><span><b>Safety exit</b><small>Cash when the market dips</small></span></label>
<fieldset><legend>Trading costs</legend><div class="cost">${Object.keys(costs).map(k => `<label><input type="radio" name="costs" value="${k}"${k === s.costs ? ' checked' : ''}>${view.costNames[k]}</label>`).join('')}</div></fieldset></div></details>
<div id="bets" role="group" aria-labelledby="bet-name" hidden><b id="bet-name">Place your bet to pull the lever</b><button type="button" data-bet="skill"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v5a5 5 0 0 1-10 0zM7 5.5H4a3.4 3.4 0 0 0 3.4 4M17 5.5h3a3.4 3.4 0 0 1-3.4 4M12 14v3.5M8.5 20h7"/></svg>It’s skill</button><button type="button" data-bet="luck"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path class="dot" d="M8.5 8.5h.01M15.5 8.5h.01M12 12h.01M8.5 15.5h.01M15.5 15.5h.01"/></svg>Just luck</button></div>
<button type="submit" id="pull">Pull the lever</button><p id="hint" role="status"></p></form>
<div id="verdict" aria-live="polite" tabindex="-1">${view.verdictHTML(results, s)}</div></div></section>

${rideHTML({ site, results, board, contest, s, view })}

${guessHTML({ site, results, board, contest, s, view })}

${field.html({ site, results, board, contest, s, view })}

${answerHTML({ site, results, board, contest, s, view })}

${vaultHTML({ site, results, board, contest, s, view })}

${pickHTML()}

${insideHTML({ site, results, board, contest, s, view })}

${endHTML({ s, view })}
</main>
<footer class="band"><p>For learning only. This is not investment advice and not an offer to buy or sell anything. You can lose money in stocks.</p><p>Data through ${through}</p></footer>
</body></html>
`
}

export const lostPage = site => `${head(site, `Page not found | ${site.name}`, 'This page does not exist.', '/')}<meta name="robots" content="noindex"></head><body><main><section class="band sky" style="min-height:100vh"><header><a class="brand" href="/">${site.name}</a></header><div class="intro"><h1>This page doesn’t exist.</h1><p><a href="/">See the 30 strategies</a></p></div></section></main></body></html>\n`
