// "Lock your own pick": follows one mix from the day a visitor chose it. No drawing and no browser here, so the build and the tests can use it too.
// `board.all` holds one row a month: every strategy's lead over the market since `board.first`, as a running sum of
// log leads times 100 with one decimal. The lead between two months is the difference between their rows.
import { ideas, mixName, monthName, readState, signed, writeState } from '../view.js'
import { dayName, dayOf, due, plus } from './vault-logic.js'

const known = /^(?=[rcpq])r?c?p?q?(-x)?$/
export const isId = id => typeof id === 'string' && known.test(id)
const monthOf = date => Number(date.slice(0, 4) + date.slice(5, 7))
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const spoken = date => dayName(dayOf(new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8)))))

/** A real day, not before the scoreboard began and not in the future. */
export function isDay(date, board, now = today()) {
  if (typeof date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(date) || date < board.locked || date > now) return false
  const day = new Date(date + 'T00:00:00Z')
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(date) // 30 February becomes 2 March
}
/** The first full month after the lock, so a pick never counts days it could already see. */
export const firstMonth = (date, board) => Math.max(board.first, plus(monthOf(date), 1))

export const idOf = state => state.mix + (state.exit ? '-x' : '')
export function nameOf(id) {
  const [mix, exit] = id.split('-')
  return mixName(Object.keys(ideas).filter(k => mix.includes(ideas[k].letter))) + (exit ? ', with safety exit' : '')
}

/** How far `id` is ahead of the market since `first`, in percent. null until its first month is scored. */
export function since(board, id, first) {
  const rows = board.all ?? [], last = rows.at(-1)
  if (!last || last.month < first) return null
  const before = rows.findLast(r => r.month < first)?.[id] ?? 0
  return { months: rows.filter(r => r.month >= first).length, last: last.month, ahead: Math.expm1((last[id] - before) / 100) * 100 }
}

export function readPick(query, board, now) {
  const date = new URLSearchParams(query).get('locked')
  return isDay(date, board, now) ? { id: idOf(readState(query)), date } : null
}
export const pickLink = ({ id, date }) => { const [mix, exit] = id.split('-'); return `${writeState({ mix, exit: !!exit, costs: 'real' })}&locked=${date}` }

const place = x => Math.abs(x) < 0.05 ? 'level with the market' : `${signed(Math.abs(x)).replace('+', '')}% ${x > 0 ? 'ahead of' : 'behind'} the market`
const lower = text => text[0].toLowerCase() + text.slice(1), upper = text => text[0].toUpperCase() + text.slice(1)

/** One pick, beside the two locked mixes over the same months. `mine` is false for a pick that came with a link. */
export function pickHTML(board, { id, date, number = 1 }, mine) {
  const first = firstMonth(date, board), now = since(board, id, first), others = board.strategies.filter(x => x !== id)
  const title = `<h3>${mine ? 'Your pick' : 'The pick in this link'}: ${lower(nameOf(id))}</h3>`
  const start = `Locked on ${spoken(date)}.${mine && number > 1 ? ` This is your pick number ${number}. Every new pick gives luck another chance.` : ''}`
  if (!now) return `${title}<strong>No scores yet</strong><p>${start} The first month to count is ${monthName(first)}. Its result should appear around ${monthName(due(first))}.</p>`
  const range = now.months === 1 ? `for ${monthName(first)}` : `from ${monthName(first)} to ${monthName(now.last)}`
  return `${title}<strong>${upper(place(now.ahead))}</strong><p>${start} Scored ${range}, after costs of 0.25% a trade.</p>`
    + `<p>In the same time: ${others.map(x => `${lower(nameOf(x))}, ${place(since(board, x, first).ahead)}`).join('; ')}.</p>${now.months < 60 ? '<p>This is still mostly luck. Even five years is short.</p>' : ''}`
}

/** A calendar file: the last day of each month for a year, from the month in which the first result should appear. */
export function calendar({ id, date }, board, link) {
  const month = due(firstMonth(date, board)), next = plus(month, 1), last = new Date(Date.UTC(Math.floor(next / 100), next % 100 - 1, 0)).getUTCDate()
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//WinOrLuck//Your pick//EN', 'BEGIN:VEVENT', `UID:pick-${id}-${date}@winorluck`, `DTSTAMP:${date.replaceAll('-', '')}T000000Z`,
    `DTSTART;VALUE=DATE:${month}${last}`, 'RRULE:FREQ=MONTHLY;BYMONTHDAY=-1;COUNT=12', 'SUMMARY:WinOrLuck: see how your pick is doing',
    `DESCRIPTION:${nameOf(id).replaceAll(',', '\\,')}\\, locked on ${spoken(date)}.\\n${link}`, `URL:${link}`, 'TRANSP:TRANSPARENT', 'END:VEVENT', 'END:VCALENDAR', '']
  return lines.map(line => line.replace(/(.{72})(?=.)/g, '$1\r\n ')).join('\r\n') // lines may not be longer than 75 bytes
}
