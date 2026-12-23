// "Which one is a real strategy?" Without JavaScript: one fixed round, with the answer behind a click.
import { chart, fairness } from '../../site/parts/guess-view.js'
import { deal } from '../../site/parts/guess-logic.js'

export const html = ({ results, view }) => {
  const r = deal(results, 4)[0], name = view.mixName(r.ideas) + (r.exit ? ', with safety exit' : ''), letter = i => 'AB'[i]
  return `<section id="guess" data-station="guess"><div class="ask" aria-live="polite" tabindex="-1"><h2>Which one is a real strategy?</h2><p>The other is just coin flips.</p></div>
<div class="play3"><div class="free" data-stage="guess"></div>
<div class="cards">${r.lines.map((line, i) => `<figure>${chart(r.lines, i)}<figcaption>${letter(i)}</figcaption></figure>`).join('')}</div></div>
<div class="act"><details class="answer"><summary>Show the answer</summary><p>${letter(r.real)} is the strategy “${name}”. ${letter(1 - r.real)} is a random walk: coin flips.</p></details></div>
<details class="fair"><summary>Is this fair?</summary><p>${fairness(results)}</p></details></section>`
}
