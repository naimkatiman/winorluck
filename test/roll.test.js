import test from 'node:test'
import assert from 'node:assert/strict'
import { RAIL, course, schedule } from '../site/3d/roll-path.js'

const plans = [['bell', 'helix'], ['seesaw', 'bars'], ['flags', 'tube'], [null, 'funnel'], ['loop', 'bars'], ['gears', 'helix'], ['lamp']].map(([toy, lane], i) => ({ id: `s${i}`, toy, lane, spot: 0.5 }))
function page(width, height, narrow, tall = 900) {
  const lane = Math.max(16, width * 0.05), R = narrow ? lane * 0.35 : lane * 0.176, gap = 95, gaps = plans.map((_, i) => [tall + i * (tall + gap), tall + gap + i * (tall + gap)])
  const last = gaps.at(-1)[1], total = last + height * 0.47 + 420, u = height * 0.47 / 400
  const way = course({ width, R, left: lane * 0.46, right: width - lane * 0.46, narrow, tray: [width * 0.6, narrow ? tall * 0.58 : tall - 80], under: tall * 0.62, gaps, cup: { x: width / 2, floor: last + height * 0.4, u }, plans })
  return { way, plan: schedule(way, height, total - height), most: total - height, R }
}

for (const [name, w, h, narrow, tall] of [['laptop', 1366, 860, false], ['phone', 390, 844, true, 1000], ['small phone', 340, 700, true, 900], ['big screen', 1920, 1080, false, 1100], ['low window', 1000, 500, false, 700]]) test(`the marble's way is whole on a ${name}`, () => {
  const { way, plan, most, R } = page(w, h, narrow, tall)
  for (let i = 1; i < way.n; i++) {
    const [a, b] = [way.pts[i - 1], way.pts[i]]; assert.ok(b.every(Number.isFinite)); assert.ok(way.along[i] - way.along[i - 1] < R * 2.2, `a hole of ${way.along[i] - way.along[i - 1]} at ${i}`)
    if (i > 1 && a[3] === RAIL && b[3] === RAIL) { const s = [0, 1, 2].reduce((n, c) => n + way.side[i * 3 + c] * way.side[i * 3 - 3 + c], 0); assert.ok(s > 0.3, `the rails twist at ${i}`) }
  }
  assert.ok(way.pts.every(p => p[0] > -R * 2 && p[0] < w + R * 2), 'inside the page')
  assert.equal(plan(0), 0); assert.ok(Math.abs(plan(most) - way.total) < 1e-3, 'the cup is reached at the end of the page')
  let last = -1; for (let s = 0; s <= most; s += 5) { const u = plan(s); assert.ok(u >= last - 1e-6, `backwards at ${s}`); last = u }
})
test('the marble stays on the screen while the visitor scrolls', () => {
  const { way, plan, most } = page(1366, 860, false)
  for (let s = 0; s <= most; s += 10) { const u = plan(s); let i = 0; while (i < way.n - 1 && way.along[i] < u) i++; const y = way.pts[i][1] - s; assert.ok(y > 0 && y < 860, `at ${s} the marble is at ${y}`) }
})
