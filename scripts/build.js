// Builds the static copy of the website in dist/ from data/ and site/. No packages needed.
import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { headers, homePage, lostPage } from '../lib/page.js'
import { checkPage } from '../lib/check.js'
import { usable, usableContest } from '../lib/usable.js'

const root = new URL('../', import.meta.url), dist = new URL('dist/', root)
const read = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'))
const [site, results, board, contest] = await Promise.all(['site/config.json', 'data/results.json', 'data/scoreboard.json', 'data/contest.json'].map(read))
if (!usable(results, board) || !usableContest(contest)) throw Error('The saved results are not complete.')
const page = homePage(site, results, board, contest)

// One stylesheet: the shared one, then one file per section.
const styles = (await readdir(new URL('site/styles/', root)).catch(() => [])).filter(f => f.endsWith('.css')).sort()
const css = (await Promise.all(['style.css', ...styles.map(f => `styles/${f}`)].map(f => readFile(new URL(`site/${f}`, root), 'utf8')))).join('\n')

await rm(dist, { recursive: true, force: true })
await mkdir(new URL('check/', dist), { recursive: true })
const put = (name, text) => writeFile(new URL(name, dist), text)
await Promise.all([
  put('index.html', page), put('check/index.html', checkPage(site)), put('404.html', lostPage(site)), put('results.json', JSON.stringify(results)), put('scoreboard.json', JSON.stringify(board)),
  put('style.css', css), put('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${site.url}/sitemap.xml\n`),
  put('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${site.url}/</loc></url><url><loc>${site.url}/check/</loc></url></urlset>\n`),
  put('_headers', `/*\n${Object.entries(headers).map(([k, v]) => `  ${k}: ${v}`).join('\n')}\n/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n`),
  ...['app.js', 'check.js', 'view.js', 'parts', 'favicon.svg', 'og.png', 'og-check.png', 'fonts', '3d', 'tickets'].map(f => cp(new URL(`site/${f}`, root), new URL(f, dist), { recursive: true }))
])
const tickets = await read('site/tickets/index.json')
if (tickets.month !== results.through) console.log(`The link previews show data through ${tickets.month}. Run scripts/tickets.cjs to draw new ones.`)
console.log(`Built dist/: "${page.match(/<h1>(.*?)<\/h1>/)[1]}"`)
