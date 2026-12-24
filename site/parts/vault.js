// The sealed scoreboard on the page: the count of days, the calendar button and what the vault says. No score is made here.
import { monthName, signed } from '../view.js'
import { sound } from '../3d/sound.js'
import { calendar, dayName, dayOf, door, due, lockedName, plus, reminder, side, waiting } from './vault-logic.js'

export function mount({ results, calm }) {
  const root = document.getElementById('scoreboard'), board = JSON.parse(root.dataset.board), $ = s => root.querySelector(s)
  const until = $('.until'), flaps = $('.flaps'), note = $('.note'), tag = $('.tag'), act = $('.act')
  let scene = null, wake = () => {}, today, tries = 0, open = null, quiet = 0, where = null
  const slots = door(board)

  // ---- the count. It is checked again every minute, so a page that stays open is right after midnight.
  function count() {
    const day = dayOf(new Date()); if (day === today) return
    today = day
    const w = waiting(board, today); until.innerHTML = `<span class="full"><b>${w.days} ${w.unit}</b> ${w.text}</span><span class="rest" aria-hidden="true">${w.rest}</span>`
    flaps.style.setProperty('--digits', Math.max(2, String(w.days).length)); flaps.innerHTML = [...String(w.days).padStart(2, '0')].map(d => `<i>${d}</i>`).join('')
    $('[data-do=calendar]').innerHTML = `Add to calendar <small>${dayName(reminder(board, today))}</small>`
    scene?.days(w.days, w.label, w.before); wake(240)
  }
  count(); act.hidden = false; setInterval(count, 60_000); document.addEventListener('visibilitychange', count)

  // ---- a note that hangs in the scene
  function place() { if (!scene || tag.hidden) return; const [x, y] = scene.world.screen('vault', ...scene.anchor(where)), b = root.getBoundingClientRect(); tag.style.left = `${Math.min(b.width - 12 - tag.offsetWidth / 2, Math.max(12 + tag.offsetWidth / 2, x))}px`; tag.style.top = `${y - b.top}px` }
  function hang(html, at, long) { tag.innerHTML = html; tag.classList.toggle('low', at !== null); tag.hidden = false; root.classList.toggle('told', at === null); where = at; place(); clearTimeout(quiet); if (long) quiet = setTimeout(() => { tag.hidden = true; root.classList.remove('told') }, long) }

  // ---- three callouts that point at the rings and at the lit pair
  const lines = $('.lines'), calls = [...root.querySelectorAll('.calls span')]; let sizes = null
  addEventListener('resize', () => { sizes = null })
  function point() {
    if (!scene) return
    const b = root.getBoundingClientRect(), small = scene.small, see = (...p) => { const [x, y] = scene.world.screen('vault', ...p); return [x - b.left, y - b.top] }
    if (sizes?.small !== small || sizes.wide !== b.width) sizes = { small, wide: b.width, all: calls.map(c => [c.offsetWidth, c.offsetHeight]) }
    const unit = Math.hypot(...((p, q) => [p[0] - q[0], p[1] - q[1]])(see(...scene.mark(0, 0)), see(...scene.mark(12, 0)))) / 4.2, next = scene.next
    const targets = [see(...scene.mark(small ? 13 : 23, 0)), see(...scene.mark(small ? 10 : 15, 1)), next < 0 ? null : see(...scene.mark(next, 0))], foot = see(...scene.anchor(null))[1]
    const [mx, my] = see(...scene.middle()), over = next >= 0 && targets[2][1] < my - 1.7 * unit, side = next >= 0 && targets[2][0] < mx ? -1 : 1, places = []
    const top = see(...scene.mark(0, 0))[1] - (small ? 0.92 : 0.8) * unit
    for (const k of [2, 0, 1]) {
      const c = calls[k], t = targets[k], line = lines.children[k]; c.hidden = !t; line.style.display = t && (k < 2 || over || !small) ? '' : 'none'; if (!t) continue
      const [w, h] = sizes.all[k]
      const at = k === 2 && !over && !small ? [side < 0 ? mx - 3.02 * unit - w : mx + 3.3 * unit, t[1] + (t[1] - my) * 0.3 - h / 2] : k === 2 ? [Math.max(t[0] - w * (small ? 0.62 : 0.32), 16), top - h] : small ? [k ? b.width - 16 - w : 16, foot + 0.62 * unit] : k ? [t[0] - 1.42 * unit - w, t[1] - 0.12 * unit] : [t[0] - 0.16 * unit - w, t[1] - 1.38 * unit]
      // The lit pair moves on every month: the other callouts make room for it.
      const first = places[0]; if (first && at[0] < first[0] + first[2] + 8 && at[0] + w + 8 > first[0] && at[1] < first[1] + first[3] + 8 && at[1] + h + 8 > first[1]) at[1] = at[1] + h / 2 < first[1] + first[3] / 2 ? first[1] - h - 10 : first[1] + first[3] + 10
      places.push([...at, w, h])
      c.style.transform = `translate(${at[0].toFixed(1)}px,${at[1].toFixed(1)}px)`
      const from = k === 2 && !over ? [side < 0 ? at[0] + w : at[0], at[1] + h / 2] : k === 2 ? [t[0], at[1] + h] : small ? [Math.min(at[0] + w - 14, Math.max(at[0] + 14, t[0])), at[1]] : k ? [at[0] + w, at[1] + h / 2] : [Math.min(at[0] + w - 12, t[0]), at[1] + h]
      const long = Math.hypot(t[0] - from[0], t[1] - from[1]), r = (k === 1 ? 0.19 : 0.235) * unit, end = [t[0] - (t[0] - from[0]) / long * r, t[1] - (t[1] - from[1]) / long * r], d = `M${from.map(n => n.toFixed(1))}L${end.map(n => n.toFixed(1))}`
      for (const p of line.querySelectorAll('path')) p.setAttribute('d', d); const dot = line.querySelector('circle'); dot.setAttribute('cx', end[0].toFixed(1)); dot.setAttribute('cy', end[1].toFixed(1))
    }
  }
  const names = board.strategies.map(id => results.strategies.find(s => s.id === id).ideas), words = { ahead: 'ahead', behind: 'behind', same: 'the same' }
  function month(i, tapped) {
    if (i === null) { if (open !== null) { tag.hidden = true; open = null } return }
    if (root.classList.contains('told')) return
    open = i; const s = slots[i]
    hang(`<b>${monthName(s.month)}</b>${s.scores ? s.scores.map((x, k) => `<span><i class="${side(x)}"></i>${k ? 'Inner' : 'Outer'} ring: ${signed(x)}</span>`).join('') : `<span>Result: around ${monthName(due(s.month))}</span>`}`, i, tapped ? 3500 : 0)
  }
  function tug() {
    const lines = board.rows.length ? ['Sealed until the numbers come in', 'Still sealed. A score is never changed.'] : ['Sealed until the numbers come in', 'Still sealed. We can’t look inside either.']
    said = lines[Math.min(tries++, 1)]; note.classList.toggle('quiet', !!scene); open = null; tag.hidden = true; root.classList.remove('told')
    if (scene) scene.tug(calm.matches); else note.textContent = said
    sound('locked'); wake(400)
  }
  let said = ''
  /** The door has slammed shut: now the vault says why. */
  function shut() { note.textContent = said; sound('thud', { hard: 0.5 }); hang(`<b>${said}</b>`, null, 3600) }

  const steps = {
    tug,
    // The browser writes the file itself: nothing is sent.
    calendar() {
      const file = URL.createObjectURL(new Blob([calendar(board, today, `${location.origin}/#scoreboard`)], { type: 'text/calendar;charset=utf-8' })), link = document.createElement('a')
      link.href = file; link.download = 'winorluck-result.ics'; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(file), 60_000)
      note.classList.remove('quiet'); note.textContent = `Open the file to save the reminder for ${dayName(reminder(board, today))}.`
    }
  }
  act.addEventListener('click', event => steps[event.target.closest('button')?.dataset.do]?.())
  tag.hidden = true

  const duel = document.getElementById('contest')
  return {
    async scene(world) {
      const { vault } = await import('../3d/vault.js'), letters = { rising: 'r', cheap: 'c', profitable: 'p', calm: 'q' }
      const made = await vault({ tug, socket: month, shut, moved() { place(); point() } }), locked = lockedName(board).match(/^(\S+ \S{3})\S* (\d+)$/)
      made.world = world; made.hole = flaps
      made.set({ slots: slots.map(s => ({ month: s.month, next: s.next, scores: s.scores?.map(side) })), strategies: names.map(list => list.map(x => letters[x])), locked: [locked[1], locked[2]] })
      const w = waiting(board, today); made.days(w.days, w.label, w.before); world.add('vault', made); scene = made; wake = n => world.wake(n); root.classList.add('on')
      new IntersectionObserver((seen, watch) => { if (seen.some(x => x.isIntersecting)) { watch.disconnect(); made.begin(calm.matches); wake(400) } }, { threshold: 0.3 }).observe(root)
      if (duel) { const { duel: build } = await import('../3d/duel.js'); const table = await build(JSON.parse(duel.dataset.contest)); world.add('duel', table); duel.classList.add('on')
        new IntersectionObserver((seen, watch) => { if (seen.some(x => x.isIntersecting)) { watch.disconnect(); table.begin(); wake(400) } }, { threshold: 0.3 }).observe(duel)
      }
    }
  }
}
