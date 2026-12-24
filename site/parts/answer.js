// The four rides on the page: choose one, take the drop. The numbers of the drop show up as the car falls.
import { sound } from '../3d/sound.js'

export function mount({ calm }) {
  const root = document.getElementById('best'), rows = [...root.querySelectorAll('tbody tr')], main = root.querySelector('.main'), said = root.querySelector('.a-said')
  const ways = rows.map(row => ({ row, perYear: Number(row.dataset.return), drop: Number(row.dataset.drop), after: row.dataset.after, cell: row.querySelector('.fell'), input: row.querySelector('input'), done: false }))
  const minus = x => `−${Math.round(-x)}%`, left = w => Math.round(100 + w.drop)
  let ride = null, chosen = 0, wake = () => {}, group = false

  const cell = (w, words, spoken) => { if (w.cell.textContent !== words) { w.cell.textContent = words; if (spoken) w.cell.setAttribute('aria-label', spoken); else w.cell.removeAttribute('aria-label') } }
  function show() {
    rows.forEach((row, i) => row.classList.toggle('chosen', i === chosen))
    main.textContent = ways[chosen].done ? 'Drop again' : 'Drop'
  }
  const told = i => { said.innerHTML = `<b>$100 became $${left(ways[i])}.</b> ${ways[i].after}` }
  /** Only said when the numbers really say so. */
  const lesson = () => {
    const by = (list, key) => [...list].sort((a, b) => key(b) - key(a)).slice(0, 2), up = by(ways, w => w.perYear), down = by(ways, w => -w.drop)
    said.innerHTML = up.every(w => down.includes(w)) ? '<b>The two that climbed highest also fell furthest.</b>' : ''
  }
  function choose(i) {
    chosen = i; ways[i].input.checked = true; if (!ride) return
    if (ways[i].done && !ride.falling()) told(i); else said.textContent = ''
    ride.choose(i); show(); wake()
  }
  function take(list) {
    if (!ride || ride.falling()) return
    group = list.length > 1; said.textContent = ''
    ride.drop(list, calm.matches); wake(400)
  }
  root.addEventListener('change', event => { if (event.target.name === 'way') choose(Number(event.target.value)) })
  main.addEventListener('click', () => take([chosen]))
  root.querySelector('.all').addEventListener('click', () => take(ways.map((_, i) => i)))
  // The whole row can be pressed, not only its name.
  root.querySelector('tbody').addEventListener('click', event => { const i = rows.indexOf(event.target.closest('tr')); if (ride && i >= 0 && !event.target.closest('label')) choose(i) })

  const on = {
    press(i) { if (!ride.falling()) { choose(i); take([i]) } },
    /** share: how much of the drop has happened, 0 to 1. */
    falling(i, share) { if (share < 1) sound('falling', { share: -ways[i].drop / 60 * share }); cell(ways[i], minus(ways[i].drop * share)) },
    fell(i, last) {
      const w = ways[i]; w.done = true; sound('thud', { hard: -w.drop / 60 }); cell(w, minus(w.drop)); w.row.classList.add('done')
      if (last) { if (group) lesson(); else if (i === chosen) told(i); show() }
    }
  }
  return {
    async scene(world) {
      const { answer } = await import('../3d/answer.js'), made = await answer(ways, on)
      ride = made; wake = n => world.wake(n); world.add('answer', made); root.classList.add('on')
      // The drops stay a question until the visitor has taken them, unless they were on screen before the scene was ready.
      const box = root.getBoundingClientRect(), read = box.top < innerHeight && box.bottom > 0
      if (!calm.matches && !read) for (const w of ways) cell(w, '?', 'Take the drop to see it')
      show()
      new IntersectionObserver((seen, watch) => { if (seen.some(x => x.isIntersecting)) { watch.disconnect(); made.start(calm.matches); world.wake(300) } }, { threshold: 0.35 }).observe(root.querySelector('[data-stage]'))
    }
  }
}
