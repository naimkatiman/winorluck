// "How": the machine pulled apart. Without 3D the parts are a list, and without JavaScript every card is open.
import { average, costs, ideas as rules } from '../strategies.js'
import { liveHTML } from '../../site/parts/inside.js'
import { marbles } from '../../site/3d/luck.js'

const study = 'https://business.columbia.edu/sites/default/files-efs/pubfiles/4048/A%20century%20of%20Market%20Liquidity%20and%20Trading%20Costs.pdf'
const library = 'https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/data_library.html'
const percent = x => `${+(x * 100).toFixed(2)}%`

/** The parts in reading order: name, label on the machine, card title, card. */
const cards = ({ results, s, view, since }) => {
  const [from, , now] = costs.real, year = m => Math.floor(m / 100)
  return [
    ['tokens', 'Tokens', 'How stocks are picked', `<p>A token is one idea, and it buys only big US companies. Rising, cheap and profitable take the top 30%. Calm takes the largest that are also in the steadiest fifth of the market.</p><p>Load several and the money is split equally, every month.</p>`],
    ['dial', 'Cost dial', 'Trading costs', `<p>Charged on every buy and every sale. “Real costs of the time” means ${percent(from[1])} until ${year(costs.real[1][0])} and ${percent(now[1])} since ${year(now[0])}. The exact steps after ${year(costs.real[1][0])} are our estimates.</p>`],
    ['switch', 'Safety exit', 'The safety exit', `<p>When the market ends a month below its ${average}-month average, the money waits in cash for the next month. Every switch costs money too.</p>`],
    ['board', 'Luck test', 'The luck test', `<p>We reshuffle history 10,000 times as if no strategy had an edge, and look at the best of the 30 each time. Each marble stands for ${10_000 / marbles} of those histories.</p><p><b>A strategy passes only if luck does as well in 5% of them or fewer.</b></p>`],
    ['flag', 'The flag', 'Your strategy’s score', `<p>The flag stands at your strategy’s real score: its average lead, measured against the swings of luck. In orange marbles, luck did at least as well.</p><p class="i-live">${liveHTML(results, s, view)}</p>`],
    ['sign', 'The sign', 'Four possible verdicts', `<dl><div><dt>It passed</dt><dd>Luck rarely does as well, even since ${since}.</dd></div><div><dt>Unproven lately</dt><dd>It passed the long test, but not since ${since}, when “rising” and “cheap” were public.</dd></div><div><dt>Could be luck</dt><dd>We can’t tell. The test often misses a small true edge.</dd></div><div><dt>Behind</dt><dd>The market earned more.</dd></div></dl>`],
    ['history', 'History', 'Where the data comes from', `<p>One turn of the big wheel is ${view.monthName(results.from)} to ${view.monthName(results.through)}. The returns come from the Kenneth R. French Data Library, which includes companies that later failed.</p><p>“The market” is all US companies in the same data.</p>`],
    ['tray', 'The tray', 'What it can’t tell you', `<p>The future. These are calculations on past data, and nobody earned these exact returns. Tax, inflation and fund fees are not included.</p><p>These ideas are famous because they worked in this data. That flatters all four.</p>`]
  ]
}

export const html = ({ site, results, s, view }) => {
  const since = Math.floor(results.publicSince / 100)
  return `<section id="how" data-station="inside"><div class="i-show">
<div class="i-say"><h2>Inside the machine</h2><p>Pick a part to see what it does.</p></div>
<div class="i-stage" data-stage="inside"></div><svg class="i-lines" aria-hidden="true"></svg>
<label class="i-pull"><span>Closed</span><input type="range" id="inside-pull" min="0" max="100" value="100" aria-label="Pull the machine apart" aria-valuetext="Apart"><span>Apart</span></label>
<ul class="i-parts">${cards({ results, s, view, since }).map(([name, label, title, text]) => `<li data-part="${name}"><button type="button" aria-expanded="false" aria-controls="inside-${name}">${label}</button><div class="i-card" id="inside-${name}"><h3>${title}</h3>${text}</div></li>`).join('')}</ul></div>
<div class="i-foot"><details><summary>All the small print</summary><div class="how">
<div><h3>How it works</h3><ul>
<li><b>The stocks.</b> Each idea buys big US companies: larger than the median company on the New York Stock Exchange. From these, rising, cheap and profitable take the companies that rank in the top 30% by New York Stock Exchange cut-offs. Calm takes the largest companies that are also in the steadiest fifth of the whole market. Bigger companies get more money.</li>
<li><b>The mix.</b> Money is split equally between the ideas you pick and rebalanced every month.</li>
<li><b>The market.</b> All US companies in the same data, weighted by size, with dividends and no costs. A cheap index fund comes very close.</li>
<li><b>Trading costs.</b> The percentage is charged on every buy and every sale. <a href="${study}">One study</a> puts it at 1% or more from 1953 to 1975, when commissions were fixed, and below 0.5% since 1991. The exact steps after 1975 are our estimates. We also estimate that each month ${rules.map(x => `${Math.round(x.turnover * 100)}% of the ${x.id} stocks`).join(', ').replace(/, ([^,]*)$/, ' and $1')} are replaced.</li>
<li><b>The luck test.</b> We reshuffle history 10,000 times as if no strategy had an edge, and look at the best of all the strategies tested together each time: the 30 here, or the 24 extra rules. A strategy passes if luck does as well in 5% of those histories or fewer.</li>
<li><b>Why ${since}?</b> By then the studies behind “rising” and “cheap” were published, so anyone could use them.</li></ul></div>
<div><h3>What this can’t tell you</h3><ul>
<li><b>The future.</b> These are calculations on past data. Nobody earned these exact returns.</li>
<li><b>Costs decide a lot.</b> Rising + cheap + profitable passes the long test if you charge today’s 0.25% all the way back to 1963. Nobody could trade that cheaply then.</li>
<li><b>These ideas are famous because they worked in this data.</b> Researchers tried many others. That flatters all four, most of all before they were published: cheap and rising by 1993, calm in 2006, profitable in 2013.</li>
<li><b>Small edges.</b> “Could be luck” means we can’t tell. In the years since ${since}, the test often misses a true edge smaller than about 2 points a year.</li>
<li><b>Tax, inflation and fund fees are not included.</b></li></ul>
<h3>Where the data comes from</h3><p>The returns come from the <a href="${library}">Kenneth R. French Data Library</a>, which includes companies that later failed. It is updated about once a month and runs one to two months behind. This site publishes statistics and charts only. The library’s authors have no part in this site.</p>
<p>You can check every step in <a href="${site.repo}">the code</a>.</p></div></div></details>
<p class="i-links"><a href="${study}">The cost study</a><a href="${library}">The data library</a><a href="${site.repo}">The code</a></p></div></section>`
}
