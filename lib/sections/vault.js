// The sealed scoreboard, and the Gemini contest once it has started. Complete without 3D or JavaScript.
import { average } from '../strategies.js'
import { door, due, lockedName, side, upcoming } from '../../site/parts/vault-logic.js'

const escape = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const months = n => `${n} ${n === 1 ? 'month' : 'months'}`
const chips = list => `<span class="chips" aria-hidden="true">${list.map(letter => `<i class="t-${letter}"></i>`).join('')}</span>`

/** A flat picture of the vault's door, for pages without 3D. The words next to it say the same. */
function dial(board) {
  const at = (i, r) => { const a = (i + 1.05 + (i > 11 ? 1.1 : 0)) * Math.PI * 2 / 26.2; return `cx="${(100 + Math.sin(a) * r).toFixed(1)}" cy="${(100 - Math.cos(a) * r).toFixed(1)}"` }
  return `<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="98" class="rim"/><circle cx="100" cy="100" r="87" class="face"/>${door(board).map((m, i) => [0, 1].map(k => `<circle ${at(i, k ? 56 : 76)} r="${k ? 5 : 6.2}" class="${m.scores ? side(m.scores[k]) : m.next ? 'next' : ''}"/>`).join('')).join('')}<path d="M88 96v-7a12 12 0 0 1 24 0v7" class="bow"/><rect x="82" y="95" width="36" height="29" rx="7" class="lock"/></svg>`
}

export function html({ site, results, board, contest, view }) {
  const n = board.rows.length, next = upcoming(board), name = view.monthName
  const ring = (id, k) => {
    const ideas = results.strategies.find(x => x.id === id).ideas, all = board.rows.map(r => r[id]), wins = all.filter(x => x > 0).length, same = all.filter(x => x === 0).length
    return `<div class="ring">${chips(ideas.map(x => view.ideas[x].letter))}<h3>${view.mixName(ideas)}</h3><small>${k ? 'Inner' : 'Outer'} ring</small>${n
      ? `<strong>Ahead in ${wins} of ${months(n)}</strong><p>${same ? `${same} the same. ` : ''}Monthly leads add up to ${view.signed(all.reduce((a, x) => a + x, 0))} points.</p>`
      : '<strong>No scores yet</strong>'}</div>`
  }
  const table = n ? `<table><thead><tr><th scope="col">Lead over the market, in points</th>${board.strategies.map(id => `<th scope="col">${view.mixName(results.strategies.find(x => x.id === id).ideas)}</th>`).join('')}</tr></thead><tbody>${board.rows.toReversed().map(r => `<tr><th scope="row">${name(r.month)}</th>${board.strategies.map(id => `<td>${view.signed(r[id])}</td>`).join('')}</tr>`).join('')}</tbody></table>` : ''
  const data = escape(JSON.stringify({ locked: board.locked, first: board.first, strategies: board.strategies, rows: board.rows.map(r => Object.fromEntries(['month', ...board.strategies].map(k => [k, r[k]]))) }))
  const tie = board.rows.some(r => board.strategies.some(id => r[id] === 0))
  const callout = (id, k) => `<span class="ring${k}"><i></i><b>${view.mixName(results.strategies.find(x => x.id === id).ideas)}</b><small>${k ? 'Inner' : 'Outer'} ring</small></span>`
  return `<section id="scoreboard"${n ? '' : ' class="fresh"'} data-station="vault" data-board="${data}">
<div class="free" data-stage="vault">${dial(board)}</div>
<div class="tell"><h2>${n ? 'The score so far' : 'Nobody knows the score yet'}</h2><p>Two strategies, locked on ${lockedName(board)}. A score is never changed.</p></div>
<div class="wait"><div class="flaps" aria-hidden="true"></div>
<p class="until">${n ? `The next result, for ${name(next)}, should appear around ${name(due(next))}.` : `The first month to count is ${name(next)}. Its result should appear around ${name(due(next))}.`}</p>
<div class="act" hidden><button type="button" class="main" data-do="calendar">Add to calendar</button><button type="button" data-do="tug">Try to open it</button></div><p class="note" role="status"></p></div>
<svg class="lines" aria-hidden="true">${'<g><path class="under"/><path/><circle r="4.5"/></g>'.repeat(3)}</svg>
<div class="calls" aria-hidden="true">${board.strategies.map(callout).join('')}<span class="next"><b>${name(next)},</b> ${n ? 'next' : 'first'} result</span></div>
<div class="tag" aria-hidden="true"></div>
<div class="foot">${board.strategies.map(ring).join('')}
<ul class="key"><li class="drops">Each result drops in a marble:</li><li><i class="ahead"></i>Ahead of the market</li><li><i class="behind"></i>Behind</li>${tie ? '<li><i class="same"></i>The same</li>' : ''}<li><i></i>Not known yet</li></ul>
<details><summary>Why lock it?</summary><div><p>Past results are easy to pick after the fact. So we fixed two mixes on ${lockedName(board)}: the one that does best in the luck test at today’s trading costs, and all four ideas together. Every month from ${name(board.first)} is scored against the market, win or lose, and a score is never changed.</p>${table}</div></details></div></section>
${duel({ site, contest, view })}`
}

/**
 * Hidden until Gemini's first complete answer. Its words are shown as plain text only.
 * The page shows a choice only once its month is over and scored, so that nobody reads it as a tip.
 */
function duel({ site, contest, view }) {
  const rows = contest?.rows ?? []
  if (!rows.length) return ''
  const scored = rows.filter(r => r.score), last = scored.at(-1), said = scored.findLast(r => r.reason), v = contest.verdict
  const player = (key, name, note) => {
    const all = scored.map(r => r.score[key]), count = f => all.filter(f).length
    const tally = [[count(x => x > 0), 'ahead'], [count(x => x < 0), 'behind'], [count(x => x === 0), 'the same']].filter(([n]) => n).map(([n, t], i) => `${i ? n : months(n)} ${t}`).join(', ')
    return `<div class="ring ${key}"><h3>${name}</h3><small>${note}</small>${last
      ? `<strong>${tally}</strong><p>Compared with always owning the market, over ${months(all.length)}. The monthly leads add up to ${view.signed(all.reduce((a, x) => a + x, 0))} points. In ${view.monthName(last.month)} it was ${last[key] === 'FULL' ? '100%' : 'half'} in the market.${key === 'ai' && !last.votes ? ' It gave no answer, so it kept its last position.' : ''}</p>`
      : `<strong>No scores yet</strong><p>Its choice for ${view.monthName(rows[0].month)} is locked. The result should appear about two months after that month ends.</p>`}</div>`
  }
  const status = v
    ? `After 60 months, Gemini earned ${Math.abs(v.overHold).toFixed(1)} points a year ${v.overHold < 0 ? 'less' : 'more'} than always owning the market. ${v.passed ? 'Its timing passed the test. About 1 in 20 players without any skill would pass too.' : 'Its timing did not pass the test. That doesn’t prove it has no skill.'}`
    : contest.closed ? `Closed after ${months(rows.length)}. ${escape(contest.closed)} The test needs 60 months, so there is no result.`
    : `Too early to tell. The one test comes after 60 months, and ${scored.length} ${scored.length === 1 ? 'is' : 'are'} scored so far.`
  // Only what is scored goes into the page. A choice for an open month stays out.
  const data = escape(JSON.stringify({ first: rows[0].month, locked: rows.length, scores: scored.map(r => ({ month: r.month, ai: r.score.ai, rule: r.score.rule })) }))
  return `<section id="contest" data-station="duel" data-contest="${data}">
<div class="free" data-stage="duel"></div>
<div class="tell"><h2>Can Gemini beat doing nothing?</h2><p><b>${status}</b></p></div>
<div class="foot">${player('ai', 'Gemini 4 Hydrogen', 'Decides once a month')}${player('rule', 'Plain trend rule', 'Follows the average')}
<ul class="key"><li><i class="ahead"></i>Ahead of the market</li><li><i class="behind"></i>Behind</li><li><i class="same"></i>The same</li>${rows.length > scored.length ? '<li><i></i>Locked, not scored</li>' : ''}${rows.length > 60 ? `<li>The beads start at month ${Math.floor((rows.length - 1) / 60) * 60 + 1}</li>` : ''}</ul>
<details><summary>How they play</summary><div><p>Doing nothing means always owning the whole market. Once a month, Google’s Gemini 4 Hydrogen gets a few market figures and chooses: 100% in the market, or half in it and half in Treasury bills, which pay interest. A plain trend rule plays too. It goes to half when the market is below its ${average}-month average.</p>
<p>It is all paper money. Each move costs 0.25% of the money moved. This is an experiment, not advice. <a href="${site.repo}/blob/main/CONTEST.md">Read the contest rules</a>.</p></div></details></div>
${said ? `<p class="said">Gemini’s reason for ${view.monthName(said.month)}: “${escape(said.reason)}” It chose this ${said.votes.filter(x => x === said.ai).length} out of ${said.votes.length} times.</p>` : ''}</section>`
}
