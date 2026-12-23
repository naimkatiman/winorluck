// The thirty strategies. These rules were fixed before the results were seen.
// `turnover` is the share of an idea's holdings replaced each month. It is our estimate.
export const ideas = [
  { id: 'rising', letter: 'r', turnover: 0.25, known: 1993 },
  { id: 'cheap', letter: 'c', turnover: 0.03, known: 1992 },
  { id: 'profitable', letter: 'p', turnover: 0.03, known: 2013 },
  { id: 'calm', letter: 'q', turnover: 0.15, known: 2006 }
]

// The cost of one buy or one sale, as a fraction of its value, from each month on.
// `real` follows Jones, "A Century of Stock Market Liquidity and Trading Costs" (2002): at least 1% from
// 1953 to 1975, when commissions were fixed, and below 0.5% since 1991. The 0.6% between and the 0.25% after are our estimates.
export const costs = {
  real: [[0, 0.01], [197505, 0.006], [199101, 0.0025]],
  modern: [[0, 0.0025]],
  low: [[0, 0.001]]
}
export const costIn = (plan, month) => plan.findLast(([from]) => month >= from)[1]
export const average = 10

export const mixes = Array.from({ length: 15 }, (_, i) => ideas.filter((_, k) => (i + 1) >> k & 1))
export const strategyId = (mix, exit) => mix.map(x => x.letter).join('') + (exit ? '-x' : '')

/**
 * For each month: 1 if the market closed the month BEFORE above its ten-month average, else 0.
 * Uses only what was known when the month began.
 */
export function inMarket(market, history) {
  if (history.length < average) throw Error('Not enough history for the exit rule.')
  const level = [1]
  for (const r of [...history, ...market]) level.push(level.at(-1) * (1 + r))
  return market.map((_, i) => {
    const end = history.length + i // index of the level at the close of the month before
    let sum = 0
    for (let k = 0; k < average; k++) sum += level[end - k]
    return level[end] > sum / average ? 1 : 0
  })
}

/** Monthly returns after costs, for one of the cost plans above. */
export function run(data, mix, exit, plan) {
  const { market, cash, ideas: series } = data
  const signal = exit ? inMarket(market, data.history) : null
  return market.map((_, i) => {
    const cost = costIn(plan, data.months[i])
    let r = 0
    for (const idea of mix) r += (series[idea.id][i] - 2 * idea.turnover * cost) / mix.length
    if (!signal) return r
    const switched = i > 0 && signal[i] !== signal[i - 1]
    return (signal[i] ? r : cash[i]) - (switched ? cost : 0)
  })
}
