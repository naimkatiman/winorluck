// Draws the picture that other apps show when somebody shares a strategy: site/tickets/<strategy>-<month>.jpg, 1200 x 630.
// Run it after a data update: node scripts/tickets.cjs <playwright folder> <browser>
// (or give one .cjs file that opens a browser and returns { b, done }). Until then the website uses its usual picture.
const [,, playwright, executablePath] = process.argv
const { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } = require('node:fs'), { join, extname, resolve } = require('node:path'), { createServer } = require('node:http'), { pathToFileURL } = require('node:url')
const root = join(__dirname, '..'), site = join(root, 'site'), out = join(site, 'tickets'), most = 60_000
const types = { '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.webp': 'image/webp' }
const open = async () => {
  if (playwright.endsWith('.cjs')) return require(resolve(playwright))({ args: [] }, 80)
  const b = await require(playwright).chromium.launch({ executablePath }); return { b, done: code => process.exit(code) } // also ends the browser; closing it first can hang on Windows
}
const server = createServer((request, response) => {
  const { pathname } = new URL(request.url, 'http://x'), path = join(site, pathname)
  if (pathname === '/') return response.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><link rel="icon" href="data:,"><link rel="stylesheet" href="/style.css">')
  if (!types[extname(path)] || !existsSync(path)) return response.writeHead(404).end()
  response.writeHead(200, { 'content-type': types[extname(path)] }).end(readFileSync(path))
}).listen(0, async () => {
  const load = path => import(pathToFileURL(join(root, path))), [{ mark, pictureName }, { ticket }] = await Promise.all([load('lib/share.js'), load('site/parts/ticket-logic.js')])
  const results = JSON.parse(readFileSync(join(root, 'data/results.json'), 'utf8')), config = JSON.parse(readFileSync(join(site, 'config.json'), 'utf8')), month = results.through
  const tickets = results.strategies.map(s => ticket(results, { mix: s.id.replace('-x', ''), exit: s.exit, costs: 'real' }, new URL(config.url).host))
  const { b, done } = await open(), page = await b.newPage()
  await page.goto(`http://127.0.0.1:${server.address().port}/`)
  const pictures = await page.evaluate(async ([list, most]) => {
    const { drawPreview, ready } = await import('/parts/ticket-art.js'), coins = await ready(), all = []
    if (!document.fonts.check('600 40px Outfit') || !document.fonts.check('500 40px Inter')) throw Error('The fonts are missing.')
    for (const t of list) {
      const canvas = drawPreview(t, coins); let text
      for (let quality = 0.92; quality > 0.4; quality -= 0.03) { text = canvas.toDataURL('image/jpeg', quality).split(',')[1]; if (text.length * 0.75 < most) break }
      all.push(text)
    }
    return all
  }, [tickets, most])
  const files = pictures.map(p => Buffer.from(p, 'base64')), large = files.findIndex(f => f.length > most)
  if (large >= 0) { console.error(`${tickets[large].id}: too large`); return done(1) }
  mkdirSync(out, { recursive: true })
  for (const old of readdirSync(out)) unlinkSync(join(out, old))
  tickets.forEach((t, i) => writeFileSync(join(out, pictureName(t.id, month)), files[i]))
  writeFileSync(join(out, 'index.json'), JSON.stringify({ month, marks: Object.fromEntries(tickets.map(t => [t.id, mark(t)])) }, null, 1) + '\n')
  console.log(`${files.length} tickets with data through ${month}, ${Math.round(Math.min(...files.map(f => f.length)) / 1000)} to ${Math.round(Math.max(...files.map(f => f.length)) / 1000)} KB each.`)
  done(0)
})
