// The rules of the guessing game. No drawing here, so that tests can check that the game is fair.
//
// How the luck line is made: it takes the real line's own half-year steps, in the same places and of the same sizes, and
// tosses a coin for the direction of each one. So both lines start at 0, have the same number of points, the same rounding,
// the same quiet and wild years and exactly the same typical step (root mean square). Only up or down is left to chance.
//
// Drift: a coin has none, and none is added. A real line would give itself away if it climbs or sinks so steadily that luck
// rarely gets as far, or if it changes direction much less often than a coin. Those are not used (`usable`), and the page
// says how many are left out.
import { random } from '../3d/random.js'

export const rounds = 5
/** A coin walk ends further out than `far` typical distances in about 1 of 7 tries, and its number of turns is further than `odd` from normal in about 1 of 5. */
export const far = 1.5, odd = 1.3

const cents = x => Math.round(x * 100)
export const steps = line => line.slice(1).map((x, i) => cents(x) - cents(line[i]))
const size = list => Math.sqrt(list.reduce((a, x) => a + x * x, 0) / list.length)
/** How far the line got, measured in the distance that coin tosses of the same sizes typically reach. */
export const reach = line => { const s = steps(line); return cents(line.at(-1)) / (size(s) * Math.sqrt(s.length)) }

/** How unusual its number of turns is. A coin turns at half of its chances; the result is in standard deviations. */
export const turning = line => {
  const s = steps(line).filter(x => x), chances = s.length - 1, turns = s.filter((x, i) => i && (x > 0) !== (s[i - 1] > 0)).length
  return (turns - chances / 2) / Math.sqrt(chances / 4)
}

/** The strategies whose line could pass for luck: all after the trading costs of their time. */
export const usable = results => results.strategies.filter(({ costs: { real: { line } } }) => Math.abs(reach(line)) <= far && Math.abs(turning(line)) <= odd)

/** A walk with the same step sizes as `line`; every direction is one toss of a fair coin. */
export function luckLine(line, next) {
  let at = 0
  return [0, ...steps(line).map(s => (at += next() < 0.5 ? Math.abs(s) : -Math.abs(s)) / 100)]
}

export function likeness(a, b) {
  const x = steps(a), y = steps(b)
  return x.reduce((sum, v, i) => sum + v * y[i], 0) / x.length / size(x) / size(y)
}
const shuffle = (list, next) => { const out = [...list]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [out[i], out[j]] = [out[j], out[i]] } return out }

/**
 * One game: five different real strategies, each beside its own luck line. `real` is 0 or 1: the side of the real one.
 * Two or three of the five ended ahead of the market and the others behind it, so "the higher one" is no better than a guess.
 */
export function deal(results, seed) {
  const next = random(seed), pool = shuffle(usable(results), next), up = s => s.costs.real.line.at(-1) > 0
  const ahead = 2 + Math.floor(next() * 2), left = { true: ahead, false: rounds - ahead }, chosen = []
  // First strategies that look unlike the ones already chosen, then any.
  for (const most of [0.8, 0.95, 2]) for (const s of pool) {
    if (chosen.includes(s) || !left[up(s)] || chosen.some(c => likeness(c.costs.real.line, s.costs.real.line) > most)) continue
    left[up(s)]--; chosen.push(s)
  }
  for (const s of pool) if (chosen.length < rounds && !chosen.includes(s)) chosen.push(s)
  return shuffle(chosen, next).map(s => {
    const line = s.costs.real.line, luck = luckLine(line, next), real = next() < 0.5 ? 0 : 1
    return { id: s.id, ideas: s.ideas, exit: s.exit, verdict: s.costs.real.verdict, real, lines: real ? [luck, line] : [line, luck] }
  })
}

/** How many of the 32 ways five coins can fall give each score: 1, 5, 10, 10, 5, 1. */
export const coins = Array.from({ length: rounds + 1 }, (_, k) => { let c = 1; for (let i = 0; i < k; i++) c = c * (rounds - i) / (i + 1); return c })

/** The result in words. Every number follows from `coins`: of 32 coins that guess too, how many do worse and how many do better. */
export function outcome(score) {
  const note = [
    'Five coin tosses miss them all once in 32 tries.', 'A coin would get 2 or 3.', 'A coin would get 2 or 3.',
    'A coin would get 2 or 3.', 'A coin gets 4 or more about once in 5 tries.', 'A coin gets all five once in 32 tries.'
  ][score]
  const rank = ['Perfectly wrong!', 'Beaten by a coin!', 'You’re a human coin!', 'You’re a human coin!', 'Sharp eye, or lucky coin?', 'All five! Skill or luck?'][score]
  const sum = list => list.reduce((a, x) => a + x, 0), worse = sum(coins.slice(0, score)), better = sum(coins.slice(score + 1)), count = n => n || 'none'
  const against = `If 32 coins guessed too, ${count(worse)} would do worse than you and ${count(better)} better.`
  return { title: `${score} of ${rounds}`, note, rank, worse, better, against, share: `I got ${score} of ${rounds} telling real stock strategies from coin flips. ${note}` }
}
