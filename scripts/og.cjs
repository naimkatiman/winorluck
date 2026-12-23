// Draws the picture shown when the site is shared. Needs Playwright: node scripts/og.cjs <playwright folder> <browser>
const [,, playwright, executablePath] = process.argv
const { readFileSync } = require('node:fs'), { join } = require('node:path')
const { chromium } = require(playwright), root = join(__dirname, '..')
;(async () => {
  const view = await import('../site/view.js'), results = JSON.parse(readFileSync(join(root, 'data/results.json'), 'utf8'))
  const site = JSON.parse(readFileSync(join(root, 'site/config.json'), 'utf8'))
  const headline = readFileSync(join(root, 'dist/index.html'), 'utf8').match(/<h1>(.*?)<\/h1>/)[1]
  const font = n => `data:font/woff2;base64,${readFileSync(join(root, `site/fonts/${n}.woff2`)).toString('base64')}`
  const css = readFileSync(join(root, 'site/style.css'), 'utf8').replace('/fonts/outfit.woff2', font('outfit')).replace('/fonts/inter.woff2', font('inter'))
  const browser = await chromium.launch({ executablePath }), page = await browser.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: 'light' })
  await page.setContent(`<style>${css} body{background:var(--sky);padding:52px 56px;display:grid;grid-template-columns:480px 1fr;gap:48px;height:630px}h1{font-size:55px;margin-top:34px}.plot{height:440px;margin-top:34px;margin-right:60px}.years{margin-right:60px}.end{font-size:32px;white-space:nowrap}</style><div><span class="brand" style="font-size:30px">${site.name}</span><h1>${headline}</h1></div><div>${view.chartHTML(results, view.start)}</div>`)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: join(root, 'site/og.png') })
  process.exit(0) // also ends the browser; closing it first can hang on Windows
})()
