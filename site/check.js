import { checkChartHTML, checkFiguresHTML, checkVerdictHTML, forms, fromPaste, pasteNote, percent, readCheck, readPaste, setName, short, test, writeCheck } from './parts/check-logic.js'

const $ = id => document.getElementById(id), form = $('check'), field = name => form.elements[name]
const help = { stocks: 'One month a line, in percent. Copy your column into the first box and the market’s, for the same months, into the second.', trades: 'One number a line: the profit or loss of each trade after costs. In a spreadsheet, copy only that column.' }
const sample = { stocks: '1.8\n-0.6', trades: '35.20\n-18.00' }
let state = readCheck(location.search)

function draw() {
  const r = test(state), pasted = state.df !== undefined
  $('verdict').innerHTML = checkVerdictHTML(state, r)
  $('chart').innerHTML = checkChartHTML(state, r)
  $('figures').innerHTML = checkFiguresHTML(state, r)
  document.querySelector('.c-key').firstChild.data = `Each marble is ${setName(state)} with no skill. `
  for (const kind of Object.keys(forms)) $(kind).hidden = kind !== state.kind || (pasted && kind === 'trades')
  $('typed').hidden = !(pasted && state.kind === 'trades')
  $('paste-help').textContent = help[state.kind]
  $('list').placeholder = sample[state.kind]
  $('list-name').textContent = state.kind === 'trades' ? 'Profit or loss' : 'Your returns'
  $('market-box').hidden = state.kind === 'trades'
  $('copied').textContent = ''
  return r
}
function mark(input, good) {
  if (good) { input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby') } else { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', 'hint') }
}
function fill() {
  field('type').value = state.kind
  field('tries').value = state.tries
  for (const name of Object.keys(forms[state.kind])) if (state[name] !== undefined) field(name).value = name === 'count' ? state.count : short(state[name])
  for (const input of form.querySelectorAll('[aria-invalid]')) mark(input, true)
  $('hint').textContent = ''
}
function set(next) {
  state = next
  draw()
  try { history.replaceState(null, '', writeCheck(state) + location.hash) } catch {} // Safari limits how often the address may change
}

form.addEventListener('input', event => {
  const { name, value } = event.target
  if (!name) return
  if (name === 'type') { $('read-note').textContent = ''; set({ ...readCheck(`?type=${value}`), tries: state.tries }); fill(); return }
  const ruleOf = n => n === 'tries' ? [0, 1, 1e5] : forms[state.kind][n], rule = ruleOf(name), x = Number(value)
  const good = value.trim() !== '' && Number.isFinite(x) && x >= rule[1] && x <= rule[2]
  const show = () => {
    mark(event.target, good)
    // Another field may still be wrong. The answer then uses that field's last good number, so say so.
    const wrong = good ? form.querySelector('.fields:not([hidden]) [aria-invalid]') : event.target, say = n => n.toLocaleString('en-US', { maximumFractionDigits: 4 })
    $('hint').textContent = wrong ? `${wrong.closest('label').querySelector('span').textContent}: use a number from ${say(ruleOf(wrong.name)[1])} to ${say(ruleOf(wrong.name)[2])}. The answer still uses ${say(state[wrong.name])}.` : ''
  }
  if (!good) return show()
  if (state.df === undefined) $('read-note').textContent = ''
  const next = { ...state, [name]: ['tries', 'count'].includes(name) ? Math.round(x) : x }
  // Typing over a pasted stock result makes it a typed one.
  if (name !== 'tries' && next.df) {
    delete next.df; $('read-note').textContent = ''
    for (const [n, [, low, high]] of Object.entries(forms[state.kind])) if (n !== name && (next[n] < low || next[n] > high)) { field(n).value = next[n] = Math.min(high, Math.max(low, next[n])); mark(field(n), true) }
  }
  set(next); show()
})
form.addEventListener('submit', event => event.preventDefault())
$('read').addEventListener('click', () => {
  const s = readPaste($('list').value, state.kind, $('market').value)
  if (s.error) { $('read-note').textContent = `${s.error} The answer on this page is still for the numbers from before.`; return }
  set(fromPaste(state.kind, s, state.tries)); fill()
  $('read-note').textContent = pasteNote(s, state.kind)
})
$('typed').addEventListener('click', () => { $('read-note').textContent = ''; set({ ...readCheck('?type=trades'), tries: state.tries }); fill(); field('count').focus() })
$('copy').addEventListener('click', async () => {
  const link = location.origin + location.pathname + writeCheck(state)
  // Where copying is blocked, the link is shown to copy by hand.
  try { await navigator.clipboard.writeText(link); $('copied').textContent = 'Link copied.' } catch { $('copied').textContent = link }
})

// Saved checks: { name: [{ date, query, chance }] }, oldest first, in this browser only.
const store = {
  read() { try { const all = JSON.parse(localStorage.getItem('checks')); return all && typeof all === 'object' && !Array.isArray(all) ? all : {} } catch { return {} } },
  write(all) { try { localStorage.setItem('checks', JSON.stringify(all)); return true } catch { return false } }
}
const usable = runs => Array.isArray(runs) ? runs.filter(r => typeof r?.query === 'string' && Number.isFinite(r.chance)) : []
function list() {
  const all = store.read(), box = $('checks')
  box.replaceChildren()
  for (const [name, saved] of Object.entries(all)) {
    const runs = usable(saved)
    if (!runs.length) continue
    const item = document.createElement('li'), link = document.createElement('a'), trail = document.createElement('span'), drop = document.createElement('button')
    link.textContent = name; link.href = '/check/' + runs.at(-1).query
    trail.textContent = `Luck does as well: ${runs.slice(-5).map(r => percent(r.chance)).join(' → ')}. Last saved ${runs.at(-1).date}.`
    drop.type = 'button'; drop.textContent = 'Remove'; drop.setAttribute('aria-label', `Remove ${name}`)
    drop.addEventListener('click', () => { const now = store.read(); delete now[name]
      const at = [...box.children].indexOf(item)
      $('save-note').textContent = store.write(now) ? `Removed ${name}.` : 'This browser doesn’t allow changes.'; list()
      const left = box.querySelectorAll('button'); (left[Math.min(at, left.length - 1)] ?? $('name')).focus()
    })
    item.append(link, trail, drop); box.append(item)
  }
  if (!box.children.length) { const none = document.createElement('li'); none.className = 'empty'; none.textContent = 'Nothing saved yet.'; box.append(none) }
}
$('save').addEventListener('submit', event => {
  event.preventDefault()
  const name = $('name').value.trim(), all = store.read()
  if (!name || name === '__proto__') return
  const d = new Date(), date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const runs = Object.hasOwn(all, name) ? usable(all[name]).filter(r => r.date !== date) : []
  all[name] = [...runs, { date, query: writeCheck(state), chance: test(state).chance }].slice(-60)
  if (!store.write(all)) { $('save-note').textContent = 'This browser doesn’t allow saving.'; return }
  $('save-note').textContent = `Saved ${name}.`
  list()
})

fill(); draw(); list()
document.documentElement.dataset.ready = 'yes'
