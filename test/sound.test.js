import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'

const site = new URL('../site/', import.meta.url), read = name => readFileSync(new URL(name, site), 'utf8')
const table = read('3d/sound.js').split('const sounds = {')[1].split('\n}\n')[0]
// Only names at the start of a line, or straight after another sound on the same line.
const names = [...table.matchAll(/(?:^  |\}, )([a-z]+)\((?:\{[^}]*\})?\) \{/gm)].map(m => m[1])

test('every sound has its own name, so none replaces another', () => {
  assert.ok(names.length > 30, `found ${names.length} sounds`)
  assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), [])
})

test('every sound that the page asks for exists', () => {
  const files = ['3d', 'parts'].flatMap(dir => readdirSync(new URL(dir, site)).filter(f => f.endsWith('.js') && !f.startsWith('three')).map(f => `${dir}/${f}`))
  const asked = files.flatMap(f => [...read(f).matchAll(/\bsound\('([a-z]+)'/g)].map(m => m[1]))
  assert.ok(asked.length > 20, `found ${asked.length} calls`)
  assert.deepEqual([...new Set(asked)].filter(n => !names.includes(n)), [])
})
