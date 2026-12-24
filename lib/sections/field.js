// "All 30": the tank. Without 3D or JavaScript the open list shows the same thing.
import { costLabels, headline, note, sentence, tallyHTML } from '../../site/parts/field.js'

export const html = ({ results, s, view }) => `<section id="all" data-station="field">
<div class="top"><div class="finding"><h2>${headline(results, s.costs)}</h2>
<p>${sentence(results, s.costs)}</p></div>
<div class="trade" role="group" aria-labelledby="trade-name"><b id="trade-name">Cut the trading costs</b><div class="cost">${Object.entries(costLabels).map(([k, name]) => `<button type="button" data-costs="${k}" aria-pressed="${k === s.costs}">${name}</button>`).join('')}</div><small class="note" aria-live="polite">${note(s.costs)}</small></div></div>
<div class="view"><div class="tag"></div><i class="stem"></i><div data-stage="field"></div><p class="cue" hidden></p><div class="map" aria-hidden="true" data-solid></div></div>
<div class="keys"><ul class="tally" aria-live="polite">${tallyHTML(results, s.costs)}</ul>
<ul class="rings" aria-label="What the rings on a post mean">${Object.values(view.ideas).map(x => `<li><i class="k-${x.letter}"></i>${x.name}</li>`).join('')}<li><i class="buoy"></i>Safety exit</li></ul></div>
<details open><summary>Show as a list</summary><div class="lists"><div><h3>Always invested</h3><ol id="rank">${view.rankingHTML(results, s, false)}</ol></div><div><h3>With the safety exit</h3><ol id="rank-exit">${view.rankingHTML(results, s, true)}</ol></div></div></details></section>`
