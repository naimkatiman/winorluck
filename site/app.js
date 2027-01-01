import { betWon, chartHTML, decadesHTML, figuresHTML, find, mixName, rankingHTML, readState, verdictHTML, writeState } from './view.js'

import { marbles } from './3d/luck.js'
import { sound, toggle } from './3d/sound.js'

const $ = id => document.getElementById(id)
const boxes = [...document.querySelectorAll('input[name=idea]')], calm = matchMedia('(prefers-reduced-motion: reduce)')
let world = null, hero = null
const ear = $('sound')
if (globalThis.AudioContext) {
  ear.hidden = false
  ear.addEventListener('click', async () => ear.setAttribute('aria-pressed', await toggle()))
  document.addEventListener('click', event => { if (event.target.closest('button,summary,a,.cost label,.exit') && !event.target.closest('#sound,#pull,[data-side],[data-bet]')) sound('tap') })
}
// Sections with their own script in parts/. Each works without 3D and may add a scene to the world.
const parts = ['end', 'ride', 'guess', 'field', 'answer', 'vault', 'pick', 'inside', 'ticket']

try {
  const response = await fetch('/results.json')
  if (!response.ok) throw Error(response.status)
  const results = await response.json()
  const able = !calm.matches && !!document.createElement('canvas').getContext('webgl2')
  let state = readState(location.search), open = !able // open: the result has been shown
  const years = Math.floor((results.through - results.from) / 100), key = `<p class="key">We replayed ${years} years of history 10,000 times with all the skill taken out. Each marble stands for ${10_000 / marbles} replays. The flag is your strategy. <b>Marbles past the flag did just as well by luck.</b></p>`
  let bet = null, tally = { right: 0, total: 0 }
  const result = () => find(results, state).costs[state.costs]

  const tell = () => {
    $('verdict').innerHTML = open ? verdictHTML(results, state, bet, tally) : key
    $('pull').textContent = open && hero ? 'Pull it again' : open ? 'See the answer' : 'Pull the lever'
    for (const part of mounted) part.told?.(open)
    document.documentElement.classList.toggle('waiting', !open)
    $('pull').hidden = !($('bets').hidden = open || !able)
    for (const button of $('bets').querySelectorAll('button')) button.setAttribute('aria-pressed', button.dataset.bet === bet)
  }
  const show = () => {
    for (const box of boxes) box.checked = state.mix.includes(box.value)
    $('exit').checked = state.exit
    if (state.exit || state.costs !== 'real') document.querySelector('.more').open = true
    for (const radio of document.querySelectorAll('input[name=costs]')) radio.checked = radio.value === state.costs
    $('chart').innerHTML = chartHTML(results, state)
    $('figures').innerHTML = figuresHTML(results, state)
    $('decades').innerHTML = decadesHTML(results, state)
    $('chart-name').textContent = mixName(find(results, state).ideas) + (state.exit ? ', with safety exit' : '')
    for (const exit of [false, true]) {
      const list = $(exit ? 'rank-exit' : 'rank'), focus = document.activeElement?.dataset?.id, inside = list.contains(document.activeElement)
      list.innerHTML = rankingHTML(results, state, exit)
      if (inside) list.querySelector(`[data-id="${focus}"]`)?.focus({ preventScroll: true })
    }
    tell()
  }
  const page = {
    results, calm, boxes,
    get state() { return state }, get result() { return result() }, get world() { return world }, get open() { return open }, get hero() { return hero },
    /** Shows another strategy everywhere. how: 'wait' (the lever must be pulled) or 'play'. */
    set: (change, how) => set(change, how)
  }
  let mounted = []
  const send = how => { hero?.set(state, results.luck[state.costs], result(), calm.matches ? 'still' : how); world?.wake() }
  const set = (change, how = 'wait') => {
    state = { ...state, ...change }
    history.replaceState(null, '', writeState(state) + location.hash)
    open = !hero || calm.matches; bet = null
    show(); send(how)
    for (const part of mounted) part.change?.(state)
  }
  const choose = (mix, more) => {
    $('hint').textContent = mix ? '' : 'A strategy needs at least one idea.'
    if (mix) set({ mix, ...more })
    return !!mix
  }
  const pull = () => {
    if (hero && !calm.matches) { hero.play(false, bet); if (innerWidth < 901) $('stage').scrollIntoView({ behavior: 'smooth', block: 'center' }); open = false; tell() } else { open = true; tell(); $('verdict').focus({ preventScroll: true }) }
  }

  $('picker').addEventListener('change', event => {
    const mix = boxes.filter(b => b.checked).map(b => b.value).join('')
    if (!choose(mix, { exit: $('exit').checked, costs: document.querySelector('input[name=costs]:checked').value })) event.target.checked = true
  })
  $('bets').addEventListener('click', event => { const button = event.target.closest('button'); if (button && !hero?.busy()) { bet = button.dataset.bet; pull() } })
  $('picker').addEventListener('submit', event => { event.preventDefault(); pull() })
  $('all').addEventListener('click', event => {
    const id = event.target.closest('button')?.dataset.id
    if (!id) return
    const [mix, exit] = id.split('-')
    $('hint').textContent = ''
    set({ mix, exit: exit === 'x' }, 'play')
    $('verdict').focus({ preventScroll: true }) // the keyboard follows the screen
    $('try').scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' })
  })
  if (location.search) show(); else tell()
  $('menu').addEventListener('click', () => $('menu').matches(':popover-open') && $('menu').hidePopover())
  // A link to a section must still end there after the parts have folded their lists away. A visitor who has moved is left alone.
  let moved = false; const move = () => { moved = true }, ways = ['wheel', 'touchmove', 'keydown', 'pointerdown']
  for (const way of ways) addEventListener(way, move, { passive: true })
  mounted = (await Promise.all(parts.map(name => import(`./parts/${name}.js`).then(m => ({ name, ...m.mount(page) })).catch(error => console.error(name, error))))).filter(Boolean)
  const land = () => { if (location.hash.length > 1 && !moved) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' }) }
  land()
  document.documentElement.dataset.ready = 'yes'

  // The 3D machine. Without it, everything above still works.
  try {
    if (!able && !calm.matches || !document.createElement('canvas').getContext('webgl2')) throw Error('no WebGL 2')
    await document.fonts.load('600 40px Outfit').catch(() => {})
    const [{ createWorld }, { machine }] = await Promise.all([import('./3d/world.js'), import('./3d/machine.js')])
    world = createWorld($('world'))
    hero = await machine({
      pull, done() {
        const right = bet && !open ? betWon(bet, result().verdict) : null
        if (right !== null) { tally.total++; tally.right += right }
        open = true; tell()
      },
      press(action) {
        if (action.token) choose(boxes.map(b => b.value).filter(l => state.mix.includes(l) !== (l === action.token)).join(''))
        if (action.exit) set({ exit: !state.exit })
        if (action.costs) set({ costs: action.costs })
        if (action.knob) { const all = ['real', 'modern', 'low']; set({ costs: all[(all.indexOf(state.costs) + 1) % 3] }) }
      }
    })
    world.add('machine', hero); open = calm.matches; tell()
    send('wait'); await world.begin()
    document.documentElement.classList.add('live')
    globalThis.winorluck = world
    // Other scenes load one by one when the machine is quiet, or at once when the visitor gets near them.
    const quiet = async () => { do await new Promise(r => setTimeout(r, 400)); while (hero?.busy()) }
    const near = name => new Promise(r => { const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { o.disconnect(); r() } }, { rootMargin: '60% 0px' }); o.observe(document.querySelector(`[data-station="${name}"]`)) })
    let queue = quiet()
    for (const part of mounted.filter(p => p.scene)) {
      let started
      const load = () => started ??= Promise.resolve(part.scene?.(world)).catch(error => { console.warn('A scene is off:', error.message); part.off?.() })
      near(part.name).then(load)
      queue = queue.then(quiet).then(load)
    }
  } catch (error) { console.warn('3D is off:', error.message); world = hero = null; open = true; tell(); for (const part of mounted) part.off?.(); land() } // without 3D some lists unfold again
  for (const way of ways) removeEventListener(way, move)
} catch (error) {
  console.error(error)
  $('hint').textContent = 'The other strategies could not be loaded. Please refresh the page.'
}
