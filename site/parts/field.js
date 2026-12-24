// The field of 30: every strategy as a post in a tank. The water level is the market.
import { costNames, find, labels, mixName, signed } from '../view.js'
import { sound } from '../3d/sound.js'

const words = ['None', 'Only one', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine']
const passed = r => r.verdict === 'won' || r.verdict === 'unproven'

/** What the three cost buttons say. */
export const costLabels = costNames
/** The finding, at one cost level, and the sentence under it. */
export function headline(results, costs) {
  const each = results.strategies.map(x => x.costs[costs]), n = each.filter(passed).length, word = words[n] ?? String(n)
  return costs === 'real' ? `${word} of ${each.length} stock strategies clearly beat the market.` : `At ${costNames[costs]} costs, ${(n === 1 ? 'one' : word).toLowerCase()} of ${each.length} clearly beat the market.`
}
export function sentence(results, costs, tank) {
  const each = results.strategies.map(x => x.costs[costs]), late = each.filter(r => r.recentLead > 0 && r.recentChance <= 0.05).length, year = Math.floor(results.publicSince / 100)
  const since = each.some(passed) ? `But since ${year}, ${late ? `only ${late} ${late === 1 ? 'has' : 'have'}` : 'none has'}. ` : ''
  return since + (costs === 'real' ? tank ? 'The water is the market. Only posts above it earned more.' : 'Points a year ahead of the market. Choose a row to load it into the machine.' : 'And nobody could trade this cheaply before the 1990s.'.slice(since ? 0 : 4).replace(/^n/, 'N'))
}
/** How many there are of each verdict. It is also the key to the colours. */
export function tallyHTML(results, costs) {
  return Object.keys(labels).map(v => [v, results.strategies.filter(x => x.costs[costs].verdict === v).length]).filter(([v, n]) => n || v === 'luck' || v === 'behind')
    .map(([v, n]) => `<li><i class="post v-${v}"></i><b>${n}</b> ${labels[v].toLowerCase()}</li>`).join('')
}
export const note = costs => costs === 'real' ? '1% until 1975, 0.25% since 1991' : 'Charged on every buy and every sale'

export function mount(page) {
  const $ = q => document.querySelector(`#all ${q}`), section = document.getElementById('all'), stage = $('[data-stage]'), tag = $('.tag'), list = $('details'), cue = $('.cue'), map = $('.map')
  const { results } = page, fine = matchMedia('(hover: hover) and (pointer: fine)')
  let field = null, over = null, picked = null, shown = '', touch = !fine.matches, slides = false, cued = 0, drawn = ''
  const own = () => page.state.mix + (page.state.exit ? '-x' : '')

  const text = () => {
    const { costs } = page.state
    $('h2').textContent = headline(results, costs); $('.finding p').textContent = sentence(results, costs, section.classList.contains('deep')); $('.tally').innerHTML = tallyHTML(results, costs); $('.note').textContent = note(costs)
    for (const b of section.querySelectorAll('[data-costs]')) b.setAttribute('aria-pressed', b.dataset.costs === costs)
    shown = ''
  }
  /** One label for the post under the pointer, else for the one that was tapped, else for your own. */
  const label = () => {
    const id = over ?? picked ?? own(), key = id + page.state.costs + own() + touch
    if (shown !== key) {
      shown = key
      const [mix, exit] = id.split('-'), x = find(results, { mix, exit: !!exit }), r = x.costs[page.state.costs], mine = id === own()
      tag.innerHTML = `<div><b>${mixName(x.ideas)}${exit ? '<small> with safety exit</small>' : ''}</b><p><span><strong>${signed(r.lead)}</strong> points a year</span><span>${labels[r.verdict]}</span></p></div>`
        + (mine ? '<em>Your pick</em>' : touch ? `<button type="button" data-id="${id}">Test it</button>` : '<em>Click to test it</em>')
    }
    return id
  }
  /** Follows the post: the label stays above the tank, a thin line runs down to it. */
  const follow = seen => {
    section.classList.toggle('ready', seen)
    const id = label(), [x, y] = field.where(id), box = tag.parentElement.getBoundingClientRect(), half = tag.offsetWidth / 2
    const at = x - box.left, left = Math.min(box.width - half, Math.max(half, at))
    tag.style.transform = `translateX(${(left - half).toFixed(1)}px)`
    const line = $('.stem'), top = tag.offsetHeight
    if (slides) overview(); if (cued >= 0) hint(seen)
    line.style.transform = `translate(${at.toFixed(1)}px,${top}px)`; line.style.height = `${Math.max(0, y - box.top - top).toFixed(1)}px`
  }
  /** On a narrow screen only a part of the tank fits. A small map shows all 30, and which part is in view. */
  const overview = () => {
    const { posts, from, to } = field.map(), key = page.state.costs + own() + (over ?? picked)
    if (drawn !== key) {
      drawn = key; const now = over ?? picked ?? own()
      map.innerHTML = `<svg viewBox="0 0 100 34" preserveAspectRatio="none">${posts.map(([id, x, lead, v]) => { const tall = Math.max(1.2, Math.abs(lead) * 5.2); return `${id === now ? `<rect class="on" x="${(x * 100 - 1.7).toFixed(2)}" width="3.4" y="0" height="34" rx="1"/>` : ''}<rect class="v-${v}" x="${(x * 100 - 0.95).toFixed(2)}" width="1.9" y="${(lead > 0 ? 13 - tall : 13).toFixed(2)}" height="${tall.toFixed(2)}"/>` }).join('')}<path d="M0 13H100"/></svg><i></i>`
    }
    const a = Math.max(0, from), b = Math.min(1, to), pane = map.lastElementChild, place = `inset:0 ${((1 - b) * 100).toFixed(1)}% 0 ${(a * 100).toFixed(1)}%`
    if (pane.dataset.at !== place) pane.style.cssText = pane.dataset.at = place
  }
  /** Says once that the posts can be pressed. It comes when the posts stand still, and leaves after the first touch. */
  const hint = seen => {
    if (!seen) return
    if (!cued) { cued = performance.now() + 3400; cue.textContent = slides ? 'Tap a post, or slide' : 'Turn the wheel' }
    if (performance.now() > cued && cue.hidden) { cue.hidden = false; field.point(over ?? picked) }
    if (!cue.hidden && !slides) { const [x, y] = field.air(), box = cue.parentElement.getBoundingClientRect(); cue.style.translate = `${(x - box.left).toFixed(1)}px ${(y - box.top).toFixed(1)}px` }
  }
  const learned = () => { if (cued >= 0) { cued = -1; cue.classList.add('gone'); setTimeout(() => { cue.hidden = true }, 350) } }
  // The buttons in the list do the loading, so the keyboard, the list and the tank all behave the same.
  const load = id => { if (!page.calm.matches) field?.hop(id); section.querySelector(`.lists [data-id="${id}"]`)?.click() }
  const point = id => { over = id; const now = over ?? picked; if (now) { const [mix, exit] = now.split('-'); sound('post', { lead: find(results, { mix, exit: !!exit }).costs[page.state.costs].lead }) } field?.point(over ?? picked); page.world?.wake() }

  section.addEventListener('click', event => {
    const costs = event.target.closest('[data-costs]')?.dataset.costs
    if (costs) learned()
    if (costs && costs !== page.state.costs) page.set({ costs })
  })
  addEventListener('pointerdown', event => { touch = event.pointerType === 'touch' }, { capture: true, passive: true })
  // Where the tank is wider than the screen it slides with the finger, and the post in the middle is chosen. Up and down still scrolls the page.
  let from = null, sliding = false
  const choose = id => { if (id !== (picked ?? own())) { picked = id; point(null) } }
  stage.addEventListener('pointerdown', event => { from = event.clientX; sliding = false }, { passive: true })
  stage.addEventListener('pointermove', event => {
    field?.stir(event.clientX, event.clientY)
    if (from === null || !field) return
    if (!sliding && Math.abs(event.clientX - from) > 8) { sliding = true; from = event.clientX; learned(); if (slides) field.hold() }
    if (!sliding) return
    if (slides) choose(field.slide(event.clientX - from))
    page.world?.wake()
  }, { passive: true })
  for (const end of ['pointerup', 'pointercancel']) addEventListener(end, () => { if (sliding && slides) choose(field.free()); from = null; sliding = false }, { passive: true })
  map.addEventListener('pointerdown', event => { const box = map.getBoundingClientRect(), x = (event.clientX - box.left) / box.width, near = field?.map().posts.reduce((a, b) => Math.abs(b[1] - x) < Math.abs(a[1] - x) ? b : a)[0]; if (near) { learned(); field.turn(near); choose(near) } })
  // Pointing at a row of the list shows its post.
  for (const [type, on] of [['pointerover', true], ['focusin', true], ['pointerout', false], ['focusout', false]]) list.addEventListener(type, event => { const id = event.target.closest('[data-id]')?.dataset.id; if (id) point(on ? id : null) })

  const off = () => { section.classList.remove('deep'); list.open = true; text() }
  // The tank replaces the open list as soon as we know that this device can show it.
  if (document.createElement('canvas').getContext('webgl2')) { section.classList.add('deep'); list.open = false }
  text()
  return {
    off,
    change(state) { text(); picked = null; field?.set(state); field?.point(over); page.world?.wake() },
    async scene(world) {
      try {
        const { tank } = await import('../3d/field.js')
        field = tank(results, {
          stage, follow,
          slides(on) { slides = on; section.classList.toggle('slides', on) },
          over(id) { if (id !== over) point(id) },
          cost(costs) { learned(); if (costs !== page.state.costs) page.set({ costs }) },
          press(id) { learned(); if (slides) field.turn(id); if (touch && id !== picked && id !== own()) { picked = id; point(null) } else load(id) }
        })
        field.set(page.state)
        world.add('field', field)
      } catch (error) { off(); throw error }
    }
  }
}
