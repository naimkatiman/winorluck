// Shows the latest results saved in the public repository, so a data update needs no new deployment.
// If they can't be read, or are incomplete, it shows the copy published with the site.
import builtResults from '../data/results.json' with { type: 'json' }
import builtBoard from '../data/scoreboard.json' with { type: 'json' }
import builtContest from '../data/contest.json' with { type: 'json' }
import tickets from '../site/tickets/index.json' with { type: 'json' }
import site from '../site/config.json' with { type: 'json' }
import { headers, homePage } from '../lib/page.js'
import { share } from '../lib/share.js'
import { usable, usableContest } from '../lib/usable.js'

const source = site.repo.replace('https://github.com/', 'https://raw.githubusercontent.com/') + '/main/data/'
const built = { results: builtResults, board: builtBoard, contest: builtContest }
const fresh = 30 * 60_000, retry = 60_000

async function read(name, request) {
  const response = await request(source + name, { signal: AbortSignal.timeout(3000), cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 1800, '300-599': 0 } } })
  if (!response.ok) throw Error(`${name}: HTTP ${response.status}`)
  return response.json()
}

/** Keeps the last good copy in memory. Never throws. */
export function createLatest(request, now = Date.now) {
  let kept = built, until = 0
  return async () => {
    if (now() < until) return kept
    // Visitors who arrive during the download get the copy we have: requests can't wait for each other here.
    until = now() + retry
    const files = ['results.json', 'scoreboard.json', 'contest.json'].map(name => read(name, request))
    files.forEach(f => f.catch(() => {})) // each failure is handled below
    let good = 0
    try {
      const [results, board] = await Promise.all([files[0], files[1]])
      if (!usable(results, board)) throw Error('The saved results are not complete.')
      // Never step back to older data than we already show.
      if (results.through >= kept.results.through && board.rows.length >= kept.board.rows.length) kept = { ...kept, results, board }
      good++
    } catch (error) {
      console.error(error.message)
    }
    try {
      const contest = await files[2], scores = c => c.rows.filter(r => r.score).length
      if (!usableContest(contest)) throw Error('The saved contest is not complete.')
      good++
      // A new record, with other rules, starts at zero.
      if (contest.fingerprint !== kept.contest.fingerprint || (contest.rows.length >= kept.contest.rows.length && scores(contest) >= scores(kept.contest))) kept = { ...kept, contest }
    } catch (error) { console.error(error.message) }
    if (good === 2) until = now() + fresh
    return kept
  }
}

const latest = createLatest((...args) => fetch(...args))

export default {
  async fetch(request, env) {
    const { pathname, search } = new URL(request.url)
    const make = {
      '/': ['text/html; charset=utf-8', d => homePage(site, d.results, d.board, d.contest, share(site, d.results, search, tickets))],
      '/results.json': ['application/json', d => JSON.stringify(d.results)],
      '/scoreboard.json': ['application/json', d => JSON.stringify(d.board)]
    }[pathname]
    if (!make) return env.ASSETS.fetch(request)
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })
    const body = make[1](await latest())
    return new Response(request.method === 'HEAD' ? null : body, { headers: { ...headers, 'Content-Type': make[0], 'Cache-Control': 'public, max-age=300' } })
  }
}
