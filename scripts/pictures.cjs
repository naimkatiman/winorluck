// Photographs the 3D machine for the loading picture and the picture shown when the site is shared.
// Needs Playwright and ffmpeg: node scripts/pictures.cjs <playwright folder> <browser>   (run "npm run build" first)
const [,, playwright, executablePath] = process.argv
const { createReadStream, existsSync, rmSync } = require('node:fs'), { join, extname } = require('node:path'), { createServer } = require('node:http'), { execFileSync } = require('node:child_process')
const { chromium } = require(playwright), root = join(__dirname, '..'), dist = join(root, 'dist')
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary' }
const server = createServer((request, response) => {
  const path = join(dist, new URL(request.url, 'http://x').pathname.replace(/\/$/, '/index.html'))
  if (!existsSync(path)) return response.writeHead(404).end()
  response.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream' }); createReadStream(path).pipe(response)
}).listen(0, async () => {
  const url = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch({ executablePath })
  const photo = async (width, height, colorScheme, css, wait, transparent) => {
    const page = await browser.newPage({ viewport: { width, height }, colorScheme })
    await page.goto(url); await page.addStyleTag({ content: css })
    await page.waitForFunction(() => document.documentElement.classList.contains('live') && window.winorluck); await page.waitForTimeout(900)
    if (wait === 'empty') await page.waitForTimeout(900); else { await page.evaluate(() => document.getElementById('pull').click()); await page.waitForTimeout(wait) }
    // Without the marble run: it belongs to the whole page. It loads last, so wait for it before hiding it.
    await page.waitForFunction(() => winorluck.front?.ready, null, { timeout: 12000 }).catch(() => {})
    await page.evaluate(() => { if (winorluck.front) winorluck.front.ready = false; winorluck.wake() }); await page.waitForTimeout(400)
    const path = join(root, `cook-${colorScheme}-${width}.png`); await page.screenshot({ path, omitBackground: transparent }); await page.close(); return path
  }
  const convert = (from, to, ...how) => { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', from, ...how, join(root, to)]); rmSync(from) }
  const alone = '.play{margin:0!important}#stage{margin:0!important}html{background:none!important}body>*:not(main):not(#world),main>*:not(#try),header,.say,form,form>*,#verdict{display:none!important}#world{background:none!important;transition:none!important}.hero{padding:0!important}.play{display:block!important;padding:0!important;max-width:none!important}#stage{position:fixed!important;inset:0!important;height:100vh!important}'
  // The picture for shared links to /check/. With "check" as the last word, only this one is drawn.
  const small = await browser.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: 'light' })
  await small.goto(url + 'check/'); await small.waitForSelector('[data-ready]')
  await small.addStyleTag({ content: '.c-back,.c-ask form,#figures,.c-do,.c-key,.c-save,.c-notes,footer,.check #verdict,.yours{display:none!important}.check main>section{padding:44px 56px!important;max-width:none!important}.check header{padding-bottom:34px!important}.brand{font-size:30px!important}.c-play{grid-template-columns:430px 1fr!important;gap:44px!important}.check h1{font-size:74px!important}.c-ask>p{font-size:24px!important}.check #verdict{min-height:0!important}.check #verdict h2{font-size:44px!important}' })
  await small.evaluate(() => document.fonts.ready); await small.screenshot({ path: join(root, 'site/og-check.png') }); await small.close()
  if (process.argv[4] === 'check') process.exit(0)
  for (const scheme of process.argv[4] === 'card' ? [] : ['light', 'dark']) convert(await photo(924, 994, scheme, alone, 'empty', true), `site/3d/${scheme === 'light' ? 'poster' : 'poster-night'}.webp`, '-quality', '80')
  const card = 'nav,form>*,#verdict,main>*:not(#try){display:none!important}.hero{min-height:630px!important;height:630px;padding:34px 56px!important}.play{grid-template-columns:500px 1fr!important;grid-template-areas:"say stage"!important;grid-template-rows:1fr!important;align-items:center;padding:0!important}header button{display:none!important}#stage{height:610px!important;align-self:center!important;margin:-30px -190px 0 -210px!important}h1{font-size:82px!important}.say p{font-size:22px!important;white-space:nowrap}.brand{font-size:30px!important}'
  convert(await photo(1200, 630, 'light', card, 6500, false), 'site/og.png', '-pix_fmt', 'rgb24')
  process.exit(0) // also ends the browser; closing it first can hang on Windows
})
