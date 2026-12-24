// The ride: 63 years as a track above or below the market. Complete without 3D: a chart, four figures and the decades.
export const html = ({ results, s, view }) => {
  const year = m => Math.floor(m / 100), line = view.find(results, s).costs[s.costs].line, now = view.rideAt(results, line, line.length - 1)
  return `<section id="ride" data-station="ride">
<div class="r-say"><h2>The ride, ${year(results.from)} to ${year(results.through)}</h2>
<p>The water is the market. Above it, you’re ahead.</p></div>
<div class="r-now" aria-hidden="true"><strong id="ride-year">${now.year}</strong><p><b id="ride-times" class="${now.side}">${now.times}</b> the market’s money</p></div>
<div class="r-stage" data-stage="ride"><div id="chart">${view.chartHTML(results, s)}</div><i id="ride-mark"></i></div>
<div class="r-desk" data-solid><div class="r-bar"><button type="button" id="ride-play" aria-label="Play the ride"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="go" d="M8 5.2v13.6c0 .9 1 1.5 1.8 1L20 13a1.2 1.2 0 0 0 0-2L9.8 4.2C9 3.7 8 4.3 8 5.2z"/><path class="stop" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg></button>
<label class="r-time"><span class="hide">Year</span><input type="range" id="ride-time" min="0" max="${line.length - 1}" step="1" value="${line.length - 1}" aria-valuetext="${now.spoken}"></label>
<p class="caption"><b id="chart-name">${view.mixName(view.find(results, s).ideas)}</b><span>Plates: points a year ahead</span></p></div>
<div class="r-more"><dl id="figures">${view.figuresHTML(results, s)}</dl></div></div>
<div class="r-decades"><h3>Lead over the market in points a year, by decade</h3><ol id="decades">${view.decadesHTML(results, s)}</ol></div></section>`
}
