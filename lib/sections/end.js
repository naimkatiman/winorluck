// The end of the page: the bowl where the long roll ends, and the choice for the next try. The buttons appear with the script that makes them work.
export const html = ({ s, view }) => `<section id="end" data-station="end">
<div class="e-say"><h2>Skill, or just luck? <br>Now you know how to ask.</h2>
<div class="e-next" hidden><p class="e-ask" role="status">Pick your next mix</p>
<div class="e-coins" role="group" aria-label="Your next mix">${Object.values(view.ideas).map(x => `<button type="button" class="k-${x.letter}" data-idea="${x.letter}" aria-pressed="${s.mix.includes(x.letter)}">${x.name}</button>`).join('')}</div>
<button type="button" class="e-again">Test this mix</button></div>
<p class="e-own">Got a backtest of your own? <a href="/check/">Check if it’s luck</a></p></div>
<div class="e-cup" data-stage="end"></div></section>`
