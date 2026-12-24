// Draws the parts of the page that change with the chosen strategy. Used by the build and by the browser.
export const ideas = {
  rising: { letter: 'r', name: 'Rising', text: 'Up the most in a year' },
  cheap: { letter: 'c', name: 'Cheap', text: 'Low price for its assets' },
  profitable: { letter: 'p', name: 'Profitable', text: 'High profit for its size' },
  calm: { letter: 'q', name: 'Calm', text: 'Smallest price swings' }
}
const letters = Object.values(ideas).map(x => x.letter).join('')
export const costNames = { real: 'Real costs of the time', modern: '0.25%', low: '0.1%' }
export const start = { mix: 'rcp', exit: false, costs: 'real' }

export function readState(query) {
  const q = new URLSearchParams(query), wanted = q.get('mix') ?? ''
  const mix = [...letters].filter(l => wanted.includes(l)).join('')
  return { mix: mix || start.mix, exit: q.get('exit') === '1', costs: Object.hasOwn(costNames, q.get('costs')) ? q.get('costs') : 'real' }
}
export const writeState = s => '?' + new URLSearchParams({ mix: s.mix, ...(s.exit && { exit: '1' }), ...(s.costs !== 'real' && { costs: s.costs }) })
export const find = (results, s) => results.strategies.find(x => x.id === s.mix + (s.exit ? '-x' : ''))

const names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const monthName = m => `${names[m % 100 - 1]} ${Math.floor(m / 100)}`
export function mixName(list) {
  if (list.length === 4) return 'All four ideas'
  const text = list.map(id => ideas[id].name.toLowerCase()).join(' + ')
  return text[0].toUpperCase() + text.slice(1)
}
export const minus = text => String(text).replace('-', '−')
const one = x => minus((Math.abs(x) < 0.05 ? 0 : x).toFixed(1))
export const signed = x => (x >= 0.05 ? '+' : '') + one(x)
export const money = x => x >= 1e6 ? `$${(x / 1e6).toFixed(2)} million` : `$${Math.round(x).toLocaleString('en-US')}`
const percent = p => p > 0.99 ? 'more than 99%' : p < 0.01 ? 'less than 1%' : `about ${Math.round(p * 100)}%`
const year = m => Math.floor(m / 100)

export const labels = { won: 'Won', unproven: 'Unproven since 1994', luck: 'Could be luck', behind: 'Behind' }

/** Was the visitor's bet right? null: neither, because the strategy lost to the market. */
export const betWon = (bet, verdict) => verdict === 'behind' ? null : (bet === 'luck') === (verdict === 'luck')
const calls = {
  skill: { won: 'Good call. This looks like skill.', unproven: 'Good call for the long run.', luck: 'You bet on skill. Not proven!', behind: 'Neither! It lost to the market.' },
  luck: { won: 'You bet on luck. This looks like skill.', unproven: 'You bet on luck. In the long run it did better than that.', luck: 'Good call. Luck could have done it.', behind: 'Neither! It lost to the market.' }
}
export function verdictHTML(results, s, bet, tally) {
  const r = find(results, s).costs[s.costs], since = year(results.publicSince)
  const best = p => `We replayed history 10,000 times with no skill in it. The best of 30 lucky strategies did as well ${percent(p)} of the time.`
  const text = {
    won: ['It won, and it still does.', `${best(r.chance)} Since ${since} its lead also passes that test.`],
    unproven: [`It won in the long run, but is unproven since ${since}.`, `${best(r.chance)} But by ${since} the best-known of these ideas were public. ${r.recentLead > 0 ? `Its lead since then is small enough to be luck (${percent(r.recentChance)}).` : 'Since then it has trailed the market.'}`],
    luck: ['It came out ahead, but that could be luck.', `${best(r.chance)} To pass, that must be 5% or less.`],
    behind: ['It did worse than the market.', 'Owning the whole US market and doing nothing would have made more money.']
  }[r.verdict]
  const cheap = s.costs !== 'real' && ['won', 'unproven'].includes(r.verdict) ? ' Remember that nobody could trade this cheaply before the 1990s.' : ''
  const calmer = r.drop - results.market.drop >= 10 ? ` But its worst drop was smaller: ${Math.round(-r.drop)}%, against ${Math.round(-results.market.drop)}% for the market.` : ''
  const right = bet && betWon(bet, r.verdict), call = bet ? `<p class="call ${right === null ? 'none' : right ? 'yes' : 'no'}"><b>${calls[bet][r.verdict]}</b>${tally?.total > 1 ? ` <span>${tally.right} of ${tally.total} bets right</span>` : ''}</p>` : ''
  // How far luck got, against the mark it has to stay under.
  const gauge = r.verdict === 'behind' ? '' : `<div class="gauge" style="--at:${(r.chance * 100).toFixed(1)}%"><i></i><em></em><span>Passes up to 5%</span><span>Luck did as well: ${percent(r.chance).replace('about ', '')}</span></div>`
  return `${call}<h2 class="v-${r.verdict}">${text[0]}</h2>${gauge}<p>${text[1]}${cheap}${calmer}</p>`
}

export function chartHTML(results, s) {
  const line = find(results, s).costs[s.costs].line
  const top = Math.max(1.3, ...line) + 0.25, bottom = Math.min(-0.2, ...line) - 0.25
  const firstYear = 1963.5, through = year(results.through) + (results.through % 100) / 12
  const x = t => (t - firstYear) / (through - firstYear) * 100, y = v => (top - v) / (top - bottom) * 100
  const at = line.map((v, i) => [x(i === line.length - 1 ? through : firstYear + i / 2).toFixed(2), y(v).toFixed(2)])
  const path = 'M' + at.map(p => p.join(' ')).join('L'), zero = y(0).toFixed(2), last = line.at(-1), since = year(results.publicSince)
  const levels = [[-3, '⅛×'], [-2, '¼×'], [-1, '½×'], [0, 'Same as the market'], [1, '2×'], [2, '4×']].filter(([v]) => v > bottom + 0.1 && v < top - (top - bottom) * 0.14)
  const times = 2 ** last, end = `${times >= 1 ? times.toFixed(1) : times.toFixed(2)}×`
  return `<div class="plot" role="img" aria-label="${mixName(find(results, s).ideas)}${s.exit ? ', with safety exit' : ''}: by ${monthName(results.through)} it had ${end} the money of the market.">
<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
<rect x="${x(since).toFixed(2)}" y="0" width="${(100 - x(since)).toFixed(2)}" height="100" class="late"/>
${levels.map(([v]) => `<line x1="0" x2="100" y1="${y(v).toFixed(2)}" y2="${y(v).toFixed(2)}" class="${v ? 'grid' : 'zero'}"/>`).join('')}
<path d="${path}L100 ${zero}L0 ${zero}Z" class="fill"/><path d="${path}" class="line"/></svg>
${levels.map(([v, t]) => `<span class="level${v ? '' : line.slice(0, 40).reduce((a, x) => a + x, 0) < 0 ? ' same over' : ' same'}" style="top:${y(v).toFixed(2)}%">${t}${v ? '<i> the market’s money</i>' : ''}</span>`).join('')}
<span class="since" style="left:${x(since).toFixed(2)}%">Since ${since}</span>
<b class="end" style="top:${y(last).toFixed(2)}%">${end}</b></div>
<div class="years" aria-hidden="true">${[1970, 1980, 1990, 2000, 2010, 2020].map(t => `<span style="left:${x(t).toFixed(2)}%">${t}</span>`).join('')}</div>`
}

export function figuresHTML(results, s) {
  const r = find(results, s).costs[s.costs], m = results.market
  const row = (name, mine, market, note = '') => `<div><dt>${name}</dt><dd><b>${mine}</b><span>${market}</span>${note}</dd></div>`
  return row('Return a year', `${one(r.perYear)}%`, `Market ${one(m.perYear)}%`)
    + row('$1,000 became', money(r.grown), `Market ${money(m.grown)}`)
    + row('Worst drop', `${minus(Math.round(r.drop))}%`, `Market ${minus(Math.round(m.drop))}%`)
    + row('10-year periods ahead', `${r.ahead10}%`, r.worst10 < 0 ? `Worst: ${one(-r.worst10)}% a year behind` : `Worst: ${one(r.worst10)}% a year ahead`)
}

export function decadesHTML(results, s) {
  const list = find(results, s).costs[s.costs].decades, most = Math.max(4, ...list.map(Math.abs))
  const titles = results.decades
  return list.map((v, i) => `<li class="${v < 0 ? 'down' : 'up'}"><i style="height:${(Math.abs(v) / most * 41).toFixed(1)}%"></i><b style="${v < 0 ? 'top' : 'bottom'}:${(50 + Math.abs(v) / most * 41).toFixed(1)}%">${signed(v)}</b><span>${titles[i]}</span></li>`).join('')
}

export function rankingHTML(results, s, exit) {
  const list = results.strategies.filter(x => x.exit === exit).map(x => ({ ...x, r: x.costs[s.costs] })).sort((a, b) => b.r.lead - a.r.lead)
  const most = Math.max(...results.strategies.map(x => Math.abs(x.costs[s.costs].lead)))
  return list.map(({ ideas: mix, r, id }) => {
    const on = id === s.mix + (s.exit ? '-x' : ''), w = (Math.abs(r.lead) / most * 50).toFixed(1)
    return `<li><button type="button" data-id="${id}" aria-pressed="${on}"><span class="n">${mixName(mix)}${exit ? '<span class="hide">, with safety exit</span>' : ''}</span><span class="t"><i class="v-${r.verdict}" style="width:${w}%;${r.lead < 0 ? 'right' : 'left'}:50%"></i></span><b>${signed(r.lead)}</b><em>${labels[r.verdict]}</em></button></li>`
  }).join('')
}


/** One point of the ride: the year, and how many times the market's money you had. */
export function rideAt(results, line, i) {
  const last = i >= line.length - 1, month = last ? results.through : (year(results.from) + Math.floor(i / 2)) * 100 + (i % 2 ? 12 : i ? 6 : results.from % 100)
  const x = 2 ** line[i], times = `${x >= 0.995 ? x.toFixed(1) : x.toFixed(2)}×`
  return { year: year(month), times, side: line[i] < -0.005 ? 'behind' : line[i] > 0.005 ? 'ahead' : 'even', spoken: `${i ? 'End of ' : ''}${monthName(month)}: ${times.slice(0, -1)} times the market’s money` }
}
