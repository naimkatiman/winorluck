// "Is your backtest just luck?" The page at /check/. Everything on it runs in the visitor's browser.
import * as check from '../site/parts/check-logic.js'
import { head } from './page.js'

export function checkPage(site) {
  const s = check.readCheck(''), r = check.test(s), trades = check.readCheck('?type=trades'), f = check.forms
  const field = (name, label, value, note, rule, kind = '') => `<label class="field${kind}"><span>${label}</span><input type="number" inputmode="decimal" step="any" name="${name}" value="${value}" min="${rule[1]}" max="${rule[2]}">${note ? `<small>${note}</small>` : ''}</label>`
  const title = 'Is your backtest just luck?', description = 'Put in a trading strategy’s results and how many versions you tried. See how often luck alone would do as well. Free, no sign-up, and pasted results never leave your browser.'
  const shared = { title, description, url: `${site.url}/check/`, image: `${site.url}/og-check.png`, alt: 'An example: a pile of marbles behind a flag. The orange ones are lucky results that did as well as the flag.' }
  return `${head(site, `${title} Free check | ${site.name}`, description, '/check/', shared)}
<script type="module" src="/check.js"></script></head><body class="check"><a class="skip" href="#verdict">Skip to the result</a><main>
<section class="c-top" id="try"><header><a class="brand" href="/">${site.name}</a><a class="c-back" href="/">Play the luck machine</a></header>
<div class="c-play"><div class="c-ask"><h1>${title}</h1>
<p>Try enough ideas and one will look good by chance. Put in your results to see how often luck does as well.</p>
<noscript><p><b>This check needs JavaScript.</b> The result shown is only an example.</p></noscript>
<form id="check" autocomplete="off" novalidate><fieldset><legend class="hide">What are you testing?</legend><div class="cost"><label><input type="radio" name="type" value="stocks" checked>A stock strategy</label><label><input type="radio" name="type" value="trades">A list of trades</label></div></fieldset>
<div class="fields" id="stocks">${field('lead', 'Lead over the market', s.lead, 'Points a year, after costs', f.stocks.lead)}${field('years', 'Years tested', s.years, '', f.stocks.years)}${field('swing', 'Swing of that lead', s.swing, 'Its yearly standard deviation (tracking error). About 4 close to the market, 8 for a focused strategy, 15 or more for a few stocks', f.stocks.swing, ' full')}</div>
<div class="fields" id="trades" hidden>${field('count', 'Trades', trades.count, '', f.trades.count)}${field('wins', 'Winning trades, %', trades.wins, '', f.trades.wins)}${field('win', 'Average win', trades.win, 'After costs, in money, pips or R', f.trades.win)}${field('loss', 'Average loss', trades.loss, 'Same unit, no minus sign', f.trades.loss)}</div>
<div class="fields">${field('tries', 'Versions you tried', s.tries, 'Every setting, market and rule, also the ones you dropped', [0, 1, 1e5], ' full')}</div>
<details id="paste"><summary>Paste the results instead</summary><div class="c-paste"><p id="paste-help">One month a line, in percent. Copy your column into the first box and the market’s, for the same months, into the second.</p><div class="c-lists"><label><span id="list-name">Your returns</span><textarea id="list" rows="6" spellcheck="false" aria-describedby="paste-help" placeholder="1.8&#10;-0.6"></textarea></label><label id="market-box"><span>The market’s returns</span><textarea id="market" rows="6" spellcheck="false" aria-describedby="paste-help" placeholder="1.2&#10;0.4"></textarea></label></div><button type="button" id="read">Use these results</button><p id="read-note" role="status"></p></div></details>
<button type="button" id="typed" hidden>Type the numbers instead</button>
<p id="hint" role="status"></p></form></div>
<div class="c-answer"><div id="verdict" aria-live="polite" tabindex="-1">${check.checkVerdictHTML(s, r)}</div>
<div id="chart">${check.checkChartHTML(s, r)}</div>
<p class="c-key">Each marble is ${check.setName(s)} with no skill. <b>Orange ones did as well as yours.</b></p>
<dl id="figures">${check.checkFiguresHTML(s, r)}</dl>
<div class="c-do"><button type="button" id="copy">Copy link to this result</button><span id="copied" role="status"></span></div></div></div></section>

<section class="c-save" id="saved"><div><h2>Check again as results come in</h2><p>Save this check under a name. After more months or trades, save it again under the same name and see whether luck is getting less likely. The list is kept in this browser. Opening a check puts its few numbers in the page’s address.</p>
<form id="save"><label class="field"><span>Name</span><input type="text" id="name" maxlength="60" required placeholder="Gold breakout"></label><button>Save this check</button></form><p id="save-note" role="status"></p></div>
<ul id="checks"><li class="empty">Nothing saved yet.</li></ul></section>

<section class="c-notes" id="limits"><div><h2>What this can’t see</h2><ul>
<li><b>Tries you leave out.</b> The answer is only as honest as that number. Checking every week and stopping when it passes also counts as extra tries.</li>
<li><b>A big loss that hasn’t come yet.</b> We tested made-up systems with no edge that win small 19 times in 20 and then lose big. With 20 versions tried, up to 7 in 10 of them passed. With 100, nearly all did at some lengths. Be very careful with grids and martingales.</li>
<li><b>Whether a list of trades beat its market.</b> Trades are compared with making nothing. If the market rose a lot, buying at random could pass too.</li>
<li><b>Mistakes in the test.</b> Using tomorrow’s data, leaving out companies that failed, or forgetting costs can beat luck every time.</li>
<li><b>The future.</b> A real edge can stop working.</li></ul></div>
<div><h2>How it works</h2><ul>
<li>We compare your average result with how much results swing (a one-sided t-test). For trades you type in, we also work out the exact odds of that many wins, and use the worse of the two. Then we ask how often the best of all your tries would do as well with no edge.</li>
<li>That treats your versions as separate ideas. If they were nearly the same, the true chance lies between “With a single try” and “Luck does this well”.</li>
<li>When you type in averages for trades, we treat every win as the same size, and every loss too. If yours vary a lot, the true chance is higher. Paste the list to include that.</li>
<li>Pasted months are compared by compounded growth. Large swings cost growth, so a higher average month can still end behind the market.</li>
<li>In pasted results, neighbours that move together count as less evidence.</li>
<li>A result passes at 5% or less. We tried it on made-up results with no edge. Apart from the hidden big losses, 0% to 6% passed.</li>
<li>Pasted results are never sent or saved. A copied link holds only the few numbers in the form, or their average and swing. <a href="${site.repo}/blob/main/site/parts/check-logic.js">Read the code</a>.</li></ul></div></section>
</main><footer class="band"><p>For learning only. This is not investment advice and not an offer to buy or sell anything. You can lose money in stocks and trading.</p></footer>
</body></html>
`
}
