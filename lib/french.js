// Reads Kenneth French's Data Library. The raw files are used in memory only and never published:
// the library allows charts and summary statistics, but not redistribution of the data.
import { inflateRawSync } from 'node:zlib'

const base = 'https://mba.tuck.dartmouth.edu/pages/faculty/ken.french/ftp/'
const monthly = 'Average Value Weighted Returns -- Monthly'

export const files = {
  market: { file: 'F-F_Research_Data_Factors', columns: { excess: 'Mkt-RF', cash: 'RF' } },
  rising: { file: '6_Portfolios_ME_Prior_12_2', table: monthly, columns: { value: 'BIG HiPRIOR' } },
  cheap: { file: '6_Portfolios_2x3', table: monthly, columns: { value: 'BIG HiBM' } },
  profitable: { file: '6_Portfolios_ME_OP_2x3', table: monthly, columns: { value: 'BIG HiOP' } },
  calm: { file: '25_Portfolios_ME_VAR_5x5', table: monthly, columns: { value: 'BIG LoVAR' } }
}

/** Returns the text of the first file in a zip archive. */
export function unzip(buffer) {
  const end = buffer.lastIndexOf(Buffer.from('504b0506', 'hex'))
  if (end < 0) throw Error('Not a zip file.')
  const entry = buffer.readUInt32LE(end + 16)
  if (buffer.readUInt32LE(entry) !== 0x02014b50) throw Error('Damaged zip file.')
  const method = buffer.readUInt16LE(entry + 10), size = buffer.readUInt32LE(entry + 20), at = buffer.readUInt32LE(entry + 42)
  const start = at + 30 + buffer.readUInt16LE(at + 26) + buffer.readUInt16LE(at + 28)
  const body = buffer.subarray(start, start + size)
  if (method !== 0 && method !== 8) throw Error('Unknown zip compression.')
  return (method ? inflateRawSync(body, { maxOutputLength: 5e7 }) : body).toString('latin1')
}

const nextMonth = m => (m % 100 === 12 ? m + 89 : m + 1)

/** Reads one monthly table: a Map from yyyymm to { column: return as a fraction }. */
export function parseTable(text, { table, columns }) {
  const lines = text.split(/\r?\n/)
  let i = 0
  if (table) {
    i = lines.findIndex(l => l.trim() === table)
    if (i < 0) throw Error(`Table not found: ${table}`)
  }
  while (i < lines.length && !/^\s*\d{6}\s*,/.test(lines[i])) i++
  if (i === lines.length) throw Error('No monthly rows found.')
  const head = lines[i - 1].split(',').map(s => s.trim())
  const at = Object.entries(columns).map(([key, name]) => {
    const n = head.indexOf(name)
    if (n < 1 || head.indexOf(name, n + 1) > 0) throw Error(`Column missing or repeated: ${name}`)
    return [key, n]
  })
  const rows = new Map()
  let last = 0
  for (; i < lines.length && /^\s*\d{6}\s*,/.test(lines[i]); i++) {
    const cells = lines[i].split(',').map(s => s.trim()), month = Number(cells[0])
    if (last && month !== nextMonth(last)) throw Error(`Month out of order after ${last}: ${month}`)
    last = month
    const row = {}
    for (const [key, n] of at) {
      const v = cells[n] === '' || cells[n] === undefined ? NaN : Number(cells[n])
      // -99.99 and -999 mark missing months.
      row[key] = Number.isFinite(v) && v > -99 ? v / 100 : null
      if (row[key] !== null && Math.abs(row[key]) > 1) throw Error(`Impossible return in ${month}.`)
    }
    rows.set(month, row)
  }
  return rows
}

export async function download(name, request = fetch) {
  const response = await request(`${base}${name}_CSV.zip`, { signal: AbortSignal.timeout(45_000) })
  if (!response.ok) throw Error(`${name}: HTTP ${response.status}`)
  return Buffer.from(await response.arrayBuffer())
}

/** Puts the five files on one calendar. `read(name)` returns a zip as a Buffer. */
export async function loadReturns(read, first = 196307) {
  const tables = {}
  await Promise.all(Object.entries(files).map(async ([key, spec]) => { tables[key] = parseTable(unzip(await read(spec.file)), spec) }))
  return align(tables, first)
}

export function align(tables, first) {
  const { market, ...ideas } = tables
  const ends = Object.values(tables).map(t => [...t.keys()].at(-1))
  const last = Math.min(...ends)
  const out = { months: [], market: [], cash: [], ideas: {}, history: [] }
  for (const key of Object.keys(ideas)) out.ideas[key] = []
  // The exit rule needs the market before the first tested month.
  for (const [month, row] of market) {
    if (month >= first) break
    if (row.excess !== null && row.cash !== null) out.history.push(row.excess + row.cash)
  }
  for (let m = first; m <= last; m = nextMonth(m)) {
    const row = market.get(m)
    if (!row || row.excess === null || row.cash === null) throw Error(`No market return for ${m}.`)
    out.months.push(m); out.market.push(row.excess + row.cash); out.cash.push(row.cash)
    for (const key of Object.keys(ideas)) {
      const v = ideas[key].get(m)?.value
      if (v === null || v === undefined) throw Error(`No ${key} return for ${m}.`)
      // The widest true gap since 1963 is 14 points. A bigger one is far more likely to be a damaged file.
      if (Math.abs(v - out.market.at(-1)) > 0.2) throw Error(`The ${key} return for ${m} is too far from the market's.`)
      out.ideas[key].push(v)
    }
  }
  return out
}
