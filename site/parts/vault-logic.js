// Dates and counting for the sealed scoreboard. No drawing here, so that the build and the tests can use it too.
import { monthName } from '../view.js'

export const sockets = 24 // two years on the vault's door

/** 202701 plus 2 is 202703. */
export const plus = (month, n) => { const k = Math.floor(month / 100) * 12 + month % 100 - 1 + n; return Math.floor(k / 12) * 100 + k % 12 + 1 }
/** The data runs one to two months behind, so January's result appears around March. */
export const due = month => plus(month, 2)

// Calendar days, without hours: summer time can't move them.
const stamp = (y, m, d) => Date.UTC(y, m - 1, d) / 864e5
const first = month => stamp(Math.floor(month / 100), month % 100, 1), last = month => first(plus(month, 1)) - 1
const written = text => { const [y, m, d] = text.split('-').map(Number); return stamp(y, m, d) }
/** The visitor's own calendar day. */
export const dayOf = date => stamp(date.getFullYear(), date.getMonth() + 1, date.getDate())
export const dayName = day => { const d = new Date(day * 864e5); return `${d.getUTCDate()} ${monthName(d.getUTCFullYear() * 100 + d.getUTCMonth() + 1)}` }
export const lockedName = board => dayName(written(board.locked))

/** The month whose result comes next. */
export const upcoming = board => board.rows.length ? plus(board.rows.at(-1).month, 1) : board.first

/** What everybody is waiting for on this day: { kind, days, unit, text, label, rest, before }.
 * The text follows "8 days "; the label is for the clock; `rest` is what is left to say next to the clock; `before` is the number one day earlier. */
export function waiting(board, today) {
  const next = upcoming(board), when = due(next), which = board.rows.length ? 'next' : 'first', name = monthName(next)
  const say = (kind, days, text, label, rest) => { const unit = days === 1 ? 'day' : 'days'; return { kind, days, unit, text, label: `${unit} ${label}`, rest, before: kind === 'late' ? Math.max(0, days - 1) : days + 1 } }
  if (!board.rows.length && today < first(next)) return say('start', first(next) - today, `until ${name}, the first month that counts. Its result should appear around ${monthName(when)}.`, `until ${name}`, `${name} is the first month that counts. Its result should appear around ${monthName(when)}.`)
  if (today < first(when)) return say('result', first(when) - today, `until ${monthName(when)}. The ${which} result, for ${name}, should appear around then.`, `until ${monthName(when)}`, `The ${which} result, for ${name}, should appear around then.`)
  return say('late', Math.max(0, today - written(board.locked)), `since we locked it. The ${which} result, for ${name}, ${today <= last(when) ? 'should appear around now' : 'is not in yet'}.`, 'since we locked it', `The ${which} result, for ${name}, ${today <= last(when) ? 'should appear around now' : 'is not in yet'}.`)
}

/** The day to look again: the end of the month in which the result should appear, or of a later month. */
export function reminder(board, today) {
  let month = due(upcoming(board))
  while (last(month) < today + 3) month = plus(month, 1)
  return last(month)
}

/** A calendar file with one all-day event. */
export function calendar(board, today, url, now = new Date()) {
  const next = upcoming(board), day = reminder(board, today), date = n => new Date(n * 864e5).toISOString().slice(0, 10).replaceAll('-', ''), clean = s => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n')
  const title = `WinOrLuck: is the ${board.rows.length ? `result for ${monthName(next)}` : 'first result'} in?`
  const text = `Two strategies were locked on ${lockedName(board)}. The result for ${monthName(next)} should appear around ${monthName(due(next))}.\n${url}`
  // Lines may not be longer than 75 bytes; the text is plain English.
  const fold = line => line.replace(/(.{72})(?=.)/g, '$1\r\n ')
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//WinOrLuck//Scoreboard//EN', 'BEGIN:VEVENT', `UID:result-${next}@winorluck`, `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART;VALUE=DATE:${date(day)}`, `DTEND;VALUE=DATE:${date(day + 1)}`, `SUMMARY:${clean(title)}`, `DESCRIPTION:${clean(text)}`, `URL:${url}`, 'TRANSP:TRANSPARENT', 'END:VEVENT', 'END:VCALENDAR', ''].map(fold).join('\r\n')
}

/** The part of the board on the door: two years, always from the start of a pair. */
export function door(board) {
  const block = Math.floor(Math.max(0, board.rows.length - 1) / sockets), from = plus(board.first, block * sockets), at = new Map(board.rows.map(r => [r.month, r]))
  return Array.from({ length: sockets }, (_, i) => { const month = plus(from, i), row = at.get(month); return { month, scores: row ? board.strategies.map(id => row[id]) : null, next: month === upcoming(board) } })
}
/** Orange is ahead, white is behind. A tie is neither. */
export const side = score => score > 0 ? 'ahead' : score < 0 ? 'behind' : 'same'
