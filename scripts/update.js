// Downloads the latest data, recalculates everything and saves it only if every check passes.
// --cached uses files already on disk. --accept allows a large change you have looked into.
import { readFile, writeFile } from 'node:fs/promises'
import { loadReturns } from '../lib/french.js'
import { source } from '../lib/source.js'
import { analyse, check, score } from '../lib/results.js'
import { scoreContest } from '../lib/contest.js'

const resultsFile = new URL('../data/results.json', import.meta.url), boardFile = new URL('../data/scoreboard.json', import.meta.url), contestFile = new URL('../data/contest.json', import.meta.url)
const old = await readFile(resultsFile, 'utf8').then(JSON.parse, e => { if (e.code === 'ENOENT') return null; throw e })
const [board, contest] = (await Promise.all([boardFile, contestFile].map(f => readFile(f, 'utf8')))).map(t => JSON.parse(t))

const data = await loadReturns(source(process.argv.includes('--cached')))
const results = analyse(data)
check(results, process.argv.includes('--accept') ? null : old)
const scored = score(board, data, new Date().toISOString().slice(0, 10))

const scoredContest = scoreContest(contest, data)

await writeFile(contestFile, JSON.stringify(scoredContest, null, 2) + '\n')
await writeFile(boardFile, JSON.stringify(scored, null, 2) + '\n')
await writeFile(resultsFile, JSON.stringify(results).replaceAll('{"id"', '\n{"id"') + '\n')
const count = v => results.strategies.filter(s => s.costs.real.verdict === v).length
console.log(`Data through ${results.through}. Won: ${count('won')}. Won, unproven since 1994: ${count('unproven')}. Could be luck: ${count('luck')}. Behind: ${count('behind')}. Months scored: ${scored.rows.length}.`)
