import { chartHTML, decadesHTML, figuresHTML, find, mixName, rankingHTML, readState, verdictHTML, writeState } from './view.js'

const $ = id => document.getElementById(id)
const boxes = [...document.querySelectorAll('input[name=idea]')]

try {
  const response = await fetch('/results.json')
  if (!response.ok) throw Error(response.status)
  const results = await response.json()
  let state = readState(location.search)

  const show = () => {
    for (const box of boxes) box.checked = state.mix.includes(box.value)
    $('exit').checked = state.exit
    for (const radio of document.querySelectorAll('input[name=costs]')) radio.checked = radio.value === state.costs
    $('verdict').innerHTML = verdictHTML(results, state)
    $('chart').innerHTML = chartHTML(results, state)
    $('figures').innerHTML = figuresHTML(results, state)
    $('decades').innerHTML = decadesHTML(results, state)
    $('chart-name').textContent = mixName(find(results, state).ideas) + (state.exit ? ', with safety exit' : '')
    for (const exit of [false, true]) {
      const list = $(exit ? 'rank-exit' : 'rank'), focus = document.activeElement?.dataset?.id, inside = list.contains(document.activeElement)
      list.innerHTML = rankingHTML(results, state, exit)
      if (inside) list.querySelector(`[data-id="${focus}"]`)?.focus({ preventScroll: true })
    }
  }
  const set = change => {
    state = { ...state, ...change }
    history.replaceState(null, '', writeState(state) + location.hash)
    show()
  }

  $('picker').addEventListener('change', event => {
    const mix = boxes.filter(b => b.checked).map(b => b.value).join('')
    $('hint').textContent = mix ? '' : 'A strategy needs at least one idea.'
    if (!mix) { event.target.checked = true; return }
    set({ mix, exit: $('exit').checked, costs: document.querySelector('input[name=costs]:checked').value })
  })
  $('all').addEventListener('click', event => {
    const id = event.target.closest('button')?.dataset.id
    if (!id) return
    const [mix, exit] = id.split('-')
    $('hint').textContent = ''
    set({ mix, exit: exit === 'x' })
    $('verdict').focus({ preventScroll: true }) // the keyboard follows the screen
    $('try').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  })
  if (location.search) show()
  document.documentElement.dataset.ready = 'yes'
} catch (error) {
  console.error(error)
  $('hint').textContent = 'The other strategies could not be loaded. Please refresh the page.'
}
