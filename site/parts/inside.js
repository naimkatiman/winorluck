// "How": the exhibit. The buttons and cards work alone; the 3D scene puts the buttons on the parts.
import * as shown from '../view.js'

const percent = p => p > 0.99 ? 'more than 99%' : p < 0.01 ? 'less than 1%' : `${Math.round(p * 100)}%`
/** What the flag says about the strategy in the machine. */
export const liveHTML = (results, s, view = shown) => {
  const strategy = view.find(results, s)
  return `<b>${view.mixName(strategy.ideas)}${s.exit ? ', with safety exit' : ''}:</b> luck did as well ${percent(strategy.costs[s.costs].chance)} of the time.`
}
const words = v => v < 4 ? 'Closed' : v > 96 ? 'Apart' : `${v}% apart`

export function mount(page) {
  const root = document.getElementById('how'), show = root.querySelector('.i-show'), slider = document.getElementById('inside-pull'), lines = root.querySelector('.i-lines')
  const parts = new Map([...root.querySelectorAll('[data-part]')].map(li => [li.dataset.part, { li, button: li.querySelector('button'), card: li.querySelector('.i-card') }]))
  let scene = null, open = null, own = false // own: the visitor holds the slider, so scrolling no longer moves the parts
  const wake = n => page.world?.wake(n)

  function pick(name) {
    open = name === open ? null : name
    for (const [key, p] of parts) { const on = key === open; p.li.classList.toggle('open', on); p.button.setAttribute('aria-expanded', on); p.line?.classList.toggle('on', on) }
    root.classList.toggle('picked', !!open)
    if (open && scene && +slider.value < 60) { own = true; slide(100) }
    scene?.pick(open); wake(120)
    // On a phone the card opens below the machine: bring it into view, but leave the machine there.
    if (open && scene && innerWidth <= 900) parts.get(open).card.scrollIntoView({ block: 'nearest', behavior: page.calm.matches ? 'auto' : 'smooth' })
  }
  function slide(v, from) {
    slider.value = v; slider.style.setProperty('--at', v / 100); slider.setAttribute('aria-valuetext', words(v))
    if (from !== 'scene') { scene?.pull(v / 100); wake(120) }
  }
  slider.addEventListener('input', () => { own = true; if (+slider.value < 30 && open) pick(open); slide(+slider.value) })
  show.addEventListener('click', event => { const li = event.target.closest('.i-parts button')?.closest('li'); if (li) pick(li.dataset.part) })
  root.addEventListener('keydown', event => { if (event.key === 'Escape' && open) { const { button } = parts.get(open); pick(open); button.focus({ preventScroll: true }) } })
  root.classList.add('one', 'soon') // soon: keeps the room of the 3D scene free, so that the page doesn't jump when it arrives
  slide(100, 'scene')

  /** Puts the buttons next to their parts, with a drawn line. `at`: name -> [x, y, ready] in pixels of the stage. */
  let wide = 0, high = 0, left = 0, top = 0, tall = 0, sizes = null
  const measure = () => { const a = show.getBoundingClientRect(), b = root.querySelector('.i-stage').getBoundingClientRect(); wide = a.width; high = a.height; left = b.left - a.left; top = b.top - a.top; tall = b.height; sizes = null; lines.setAttribute('viewBox', `0 0 ${wide} ${high}`) }
  function place(at, layout) {
    sizes ??= new Map([...parts].map(([k, p]) => [k, [p.button.offsetWidth, p.button.offsetHeight]]))
    const card = open && parts.get(open).card, box = card && [card.offsetLeft + card.offsetWidth + 12, card.offsetTop + card.offsetHeight + 10]
    for (const [name, [px, py, ready]] of at) {
      const p = parts.get(name), [w, h] = sizes.get(name), [dx, dy, side] = layout[name], x = px + left, y = py + top
      const cx0 = side ? (side < 0 ? w / 2 + 12 : wide - w / 2 - 12) : Math.min(wide - w / 2 - 12, Math.max(w / 2 + 12, x + dx)), cy = Math.min(top + tall - h / 2 - 4, y + dy)
      // A button never hides under the open card.
      const cx = box && !side && cx0 - w / 2 < box[0] && cy - h / 2 < box[1] ? box[0] + w / 2 : cx0
      p.button.style.transform = `translate(${(cx - w / 2).toFixed(1)}px,${(cy - h / 2).toFixed(1)}px)`
      p.button.style.opacity = p.line.style.opacity = ready.toFixed(2); p.button.style.visibility = ready < 0.05 ? 'hidden' : ''
      // The line ends at the edge of the button.
      const ex = x - cx, ey = y - cy, k = Math.min(1, 1 / Math.max(Math.abs(ex) / (w / 2), Math.abs(ey) / (h / 2), 0.001))
      p.path.setAttribute('d', `M${x.toFixed(1)} ${y.toFixed(1)}L${(cx + ex * k).toFixed(1)} ${(cy + ey * k).toFixed(1)}`)
      p.dot.setAttribute('cx', x.toFixed(1)); p.dot.setAttribute('cy', y.toFixed(1)); p.ring.setAttribute('cx', x.toFixed(1)); p.ring.setAttribute('cy', y.toFixed(1))
    }
  }

  return {
    off() { root.classList.remove('one', 'soon') }, // without 3D all cards are open
    change(state) { root.querySelector('.i-live').innerHTML = liveHTML(page.results, state); scene?.set(state) },
    async scene(world) {
      const { inside } = await import('../3d/inside.js')
      const made = await inside({ results: page.results, state: page.state, stage: root.querySelector('.i-stage'), on: {
        pick, place, resize: measure, over(name) { for (const [key, p] of parts) p.li.classList.toggle('near', key === name) },
        // Scrolling pulls the parts, until the visitor takes the slider.
        scroll(v) { if (!own) slide(Math.round(v * 100)) }, away() { own = false }
      } })
      const make = (tag, box, names) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in names) e.setAttribute(k, names[k]); box.append(e); return e }
      for (const p of parts.values()) { p.line = make('g', lines, {}); p.path = make('path', p.line, {}); p.ring = make('circle', p.line, { r: 8, class: 'ring' }); p.dot = make('circle', p.line, { r: 3.5 }) }
      root.classList.add('on'); measure(); new ResizeObserver(measure).observe(show); document.fonts?.ready.then(measure)
      world.add('inside', made); scene = made
      if (open) { const name = open; open = null; pick(name) }
      wake(120)
    }
  }
}
