// Turns monthly returns into what the site publishes: statistics and chart points, never raw data.
import { costs, mixes, run, strategyId } from './strategies.js'
import { binsOf, lead, luckTest, perYear, windows, worstDrop } from './stats.js'

export const publicSince = 199401 // the first January after the "cheap" and "rising" ideas were both published
const round = (x, d) => Number(x.toFixed(d)) + 0
const pct = x => round(x * 100, 2)

export const verdict = (ahead, chance, recentAhead, recentChance) =>
  ahead <= 0 ? 'behind' : chance > 0.05 ? 'luck' : recentAhead > 0 && recentChance <= 0.05 ? 'won' : 'unproven'

// 1963-69 first, then full decades. A new decade joins once it has twelve months.
export function decadesOf(months) {
  const out = []
  for (let y = 1960; y * 100 <= months.at(-1); y += 10) {
    const from = months.findIndex(m => m >= y * 100), to = months.findLastIndex(m => m < (y + 10) * 100) + 1
    if (to - from >= 12) out.push({ name: y === 1960 ? '1963–69' : `${y}s`, from, to })
  }
  return out
}

export function analyse(data) {
  const { months, market } = data, decades = decadesOf(months)
  const cut = m => { const i = months.findIndex(x => x >= m); if (i < 0) throw Error('Not enough data.'); return i }
  const recent = cut(publicSince), all = perYear(market), recentMarket = perYear(market.slice(recent))
  const list = [false, true].flatMap(exit => mixes.map(mix => ({ id: strategyId(mix, exit), mix, exit, costs: {} }))), luck = {}
  for (const [name, cost] of Object.entries(costs)) {
    const returns = list.map(s => run(data, s.mix, s.exit, cost)), leads = returns.map(r => lead(r, market))
    const whole = luckTest(leads), late = luckTest(leads.map(d => d.slice(recent)))
    luck[name] = binsOf(whole.best)
    list.forEach((s, k) => {
      const r = returns[k], d = leads[k], ten = windows(d, 10)
      const ahead = perYear(r) - all, lately = perYear(r.slice(recent)) - recentMarket
      let sum = 0
      // Twice a year: how many times the market's money you would have, as a power of two.
      const line = [0]
      d.forEach((x, i) => { sum += x; if (months[i] % 100 % 6 === 0 || i === d.length - 1) line.push(round(sum / Math.LN2, 2)) })
      s.costs[name] = {
        perYear: pct(perYear(r)), lead: pct(ahead), drop: pct(worstDrop(r)),
        score: round(whole[k].score, 2), chance: round(whole[k].chance, 3), recentLead: pct(lately), recentChance: round(late[k].chance, 3),
        ahead10: Math.round(ten.ahead * 100), worst10: pct(ten.worst),
        grown: Number(r.reduce((g, x) => g * (1 + x), 1000).toPrecision(3)),
        decades: decades.map(({ from, to }) => pct(perYear(r.slice(from, to)) - perYear(market.slice(from, to)))),
        verdict: verdict(ahead, whole[k].chance, lately, late[k].chance), line
      }
    })
  }
  return {
    from: months[0], through: months.at(-1), publicSince, decades: decades.map(d => d.name),
    market: { perYear: pct(all), drop: pct(worstDrop(market)), grown: Number(market.reduce((g, x) => g * (1 + x), 1000).toPrecision(3)) },
    luck,
    strategies: list.map(({ id, mix, exit, costs }) => ({ id, ideas: mix.map(x => x.id), exit, costs }))
  }
}

/** Stops a bad download from reaching the site. */
export function check(next, old) {
  if (next.strategies.length !== 30) throw Error('Expected 30 strategies.')
  if (JSON.stringify(next).includes('null')) throw Error('A result is missing.')
  if (next.market.perYear < 8 || next.market.perYear > 13) throw Error(`The market's return looks wrong: ${next.market.perYear}%.`)
  if (!old) return
  if (next.through < old.through) throw Error(`The new data ends earlier (${next.through}) than the published data (${old.through}).`)
  for (const s of next.strategies) {
    const was = old.strategies.find(x => x.id === s.id)
    if (!was) throw Error(`Unknown strategy: ${s.id}`)
    for (const [name, now] of Object.entries(s.costs)) {
      const before = was.costs[name], moved = Math.abs(now.lead - before.lead)
      if (moved > 0.3) throw Error(`${s.id} moved by ${moved.toFixed(2)} points a year since the last update. Look at the data before publishing.`)
      // Decades that are over can only change if the library rewrote its history.
      before.decades.slice(0, -1).forEach((x, i) => { if (Math.abs(x - now.decades[i]) > 1) throw Error(`${s.id}: the ${next.decades[i]} changed. Look at the data before publishing.`) })
      if (next.through === old.through && now.verdict !== before.verdict) throw Error(`${s.id}: the verdict changed without a new month. Look at the data before publishing.`)
    }
  }
}

/** Adds newly finished months to the scoreboard: the lead over the market, in points. A score, once written, is never changed. */
export function score(board, data, today) {
  const rows = [...board.rows]
  data.months.forEach((month, i) => {
    if (month < board.first || rows.some(r => r.month === month)) return
    if (rows.length && month < rows.at(-1).month) throw Error('A scoreboard month is missing.')
    const row = { month, recorded: today }
    for (const id of board.strategies) {
      const mix = mixes.find(m => strategyId(m, false) === id)
      row[id] = pct(run(data, mix, false, costs[board.costs])[i] - data.market[i])
    }
    rows.push(row)
  })
  return { ...board, rows, all: follow(board, data) }
}

/**
 * For visitors who lock their own pick: every strategy's lead since the first scored month, at the scoreboard's costs.
 * Running sums with one decimal only, so this stays a statistic and not a copy of the library's monthly data. A saved month is never changed.
 */
function follow(board, data) {
  const all = [...board.all ?? []], start = data.months.indexOf(board.first), known = all.at(-1)?.month ?? 0
  if (start < 0 || data.months.at(-1) <= known) return all
  const sums = [false, true].flatMap(exit => mixes.map(mix => {
    let sum = 0
    return [strategyId(mix, exit), lead(run(data, mix, exit, costs[board.costs]), data.market).map((x, i) => i < start ? 0 : sum += x)]
  }))
  data.months.forEach((month, i) => {
    if (i >= start && month > known) all.push({ month, ...Object.fromEntries(sums.map(([id, s]) => [id, round(s[i] * 100, 1)])) })
  })
  return all
}
