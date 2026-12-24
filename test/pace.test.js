import test from 'node:test'
import assert from 'node:assert/strict'
import { pace } from '../site/3d/pace.js'

/** Runs half a minute on a device that needs `work` ms for the full picture; each step down is cheaper. */
function run(work, { limit = 16.7, hiccups = false } = {}) {
  const cost = [1, 0.95, 0.8, 0.7, 0.45], steps = []; let time = 0, frame = 0
  const p = pace(1, 4, at => steps.push({ at, time })); p.rest(90)
  while (time < 30000) { const ms = hiccups && ++frame % 60 === 0 ? 400 : Math.max(limit, Math.ceil(work * cost[p.at] / 16.7) * 16.7); time += ms; p.tick(ms) }
  return { at: p.at, steps }
}

test('slow devices reach the plainest picture within 12 seconds, however slow they are', () => {
  for (const work of [25, 80, 330, 1000]) { const r = run(work); assert.equal(r.at, 4, `${work} ms`); assert.ok(r.steps.at(-1).time < 12000, `${work} ms took ${r.steps.at(-1).time}`) }
})
test('a fast device goes up, and single hiccups do not bring it down', () => {
  assert.equal(run(8).at, 0); assert.equal(run(8, { hiccups: true }).at, 0)
})
test('a browser that saves power is not taken for a slow device', () => assert.equal(run(8, { limit: 33.3 }).at, 1))
