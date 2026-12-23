// Asks Gemini for next month's decision and saves it in data/contest.json. Runs from the 20th to the 25th.
// --test makes one real call and shows the answer, but saves nothing.
import { readFile, writeFile } from 'node:fs/promises'
import { loadReturns } from '../lib/french.js'
import { source } from '../lib/source.js'
import { dataFor, decide, factsOf, fingerprint, firstDay, lastDay, monthToDecide, nextMonth, question, ruleChoice, system, votes } from '../lib/contest.js'
import { ask, body } from '../lib/gemini.js'

const file = new URL('../data/contest.json', import.meta.url), test = process.argv.includes('--test'), key = process.env.OPENROUTER_API_KEY?.trim()
const now = new Date(), today = now.toISOString().slice(0, 10)
const stop = (message, code = 0) => { console.log(message); process.exitCode = code }

async function main() {
  const contest = JSON.parse(await readFile(file, 'utf8')), started = contest.rows.length > 0
  if (!key && (test || !started)) return stop('There is no OPENROUTER_API_KEY yet, so Gemini was not asked.', test ? 1 : 0)
  if (contest.fingerprint !== fingerprint(body)) return stop('The contest rules changed. See CONTEST.md: a change needs a new record.', 1)
  const month = monthToDecide(now) ?? (test ? nextMonth(now.getUTCFullYear() * 100 + now.getUTCMonth() + 1) : null)
  if (!test) {
    if (contest.closed) return stop(`The contest is closed. ${contest.closed}`)
    if (!month) return stop(`Decisions are made from the ${firstDay}th to the ${lastDay}th.`)
    if (contest.rows.at(-1)?.month >= month) return stop(`${month} is already decided.`)
  }

  const data = await loadReturns(source(process.argv.includes('--cached')))
  let behind = 0
  for (let m = data.months.at(-1); m < month; m = nextMonth(m)) behind++
  if (behind > 4) return stop(`The data is too old: it ends in ${data.months.at(-1)}.`, 1)

  if (test) {
    const facts = factsOf(data), asked = question(month, facts)
    try {
      const a = await ask(system, asked, { key })
      return stop(`${asked}\n\nGemini: ${a.choice}. ${a.reason}\nPlain rule: ${ruleChoice(facts)}\nModel: ${a.model}. Cost: $${a.cost}. Nothing was saved.`)
    } catch (e) { return stop(`The test call failed. ${e.message}`, 1) }
  }

  // Answers from earlier days of this month are kept, with the figures they were based on. Only the missing ones are asked for.
  const { facts, answers } = contest.pending?.month === month ? contest.pending : { facts: factsOf(data), answers: [] }
  let problem = key ? null : 'There is no OPENROUTER_API_KEY.'
  try { while (!problem && answers.length < votes) answers.push(await ask(system, question(month, facts), { key })) } catch (e) { problem = e.message }
  const save = next => writeFile(file, JSON.stringify(next, null, 2) + '\n')
  if (problem && now.getUTCDate() < lastDay) {
    if (answers.length) await save({ ...contest, pending: { month, facts, answers } })
    return stop(`${answers.length} of ${votes} answers so far. ${problem} The next run asks for the rest.`, 1)
  }
  const next = decide(contest, month, facts, answers, { today, ruleFor: m => ruleChoice(factsOf(dataFor(m, data))) })
  await save(next)
  const row = next.rows.at(-1)
  if (!row) return stop(`No complete answer, so the contest has not started. ${problem}`, 1)
  if (next.closed) return stop(`The contest is closed. ${next.closed}`, 1)
  if (problem) return stop(`${month}: no complete answer. ${problem} Gemini stays at ${row.ai}.`, 1)
  console.log(`${month}: Gemini ${row.ai} (${row.votes.join(', ')}), plain rule ${row.rule}. Cost: $${row.spent}.`)
}

await main()
