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
    const w = waiting(board, today); until.innerHTML = `<b>${w.days} ${w.unit}</b> ${w.text}`
    flaps.innerHTML = [...String(w.days).padStart(2, '0')].map(d => `<i>${d}</i>`).join('')
    $('[data-do=calendar]').innerHTML = `Add to calendar <small>${dayName(reminder(board, today))}</small>`
    scene?.days(w.days, w.label); wake(240)
  }
  count(); act.hidden = false; setInterval(count, 60_000); document.addEventListener('visibilitychange', count)

  // ---- a note that hangs in the scene
  function place() { if (!scene || tag.hidden) return; const [x, y] = scene.world.screen('vault', ...scene.anchor(where)), b = root.getBoundingClientRect(); tag.style.left = `${Math.min(b.width - 12 - tag.offsetWidth / 2, Math.max(12 + tag.offsetWidth / 2, x))}px`; tag.style.top = `${y - b.top}px` }
  function hang(html, at, long) { tag.innerHTML = html; tag.classList.toggle('low', at !== null); tag.hidden = false; where = at; place(); clearTimeout(quiet); if (long) quiet = setTimeout(() => { tag.hidden = true }, long) }
  const names = board.strategies.map(id => results.strategies.find(s => s.id === id).ideas), words = { ahead: 'ahead', behind: 'behind', same: 'the same' }
  function month(i, tapped) {
    if (i === null) { if (open !== null) { tag.hidden = true; open = null } return }
    open = i; const s = slots[i]
    hang(`<b>${monthName(s.month)}</b>${s.scores ? s.scores.map((x, k) => `<span><i class="${side(x)}"></i>${k ? 'Inner' : 'Outer'} ring: ${signed(x)}</span>`).join('') : `<span>Result: around ${monthName(due(s.month))}</span>`}`, i, tapped ? 3500 : 0)
  }
  function tug() {
    const lines = board.rows.length ? ['Sealed until the numbers come in', 'Still sealed. A score is never changed.'] : ['Sealed until the numbers come in', 'Still sealed. We can’t look inside either.']
    const line = lines[Math.min(tries++, 1)]; note.textContent = line; scene?.tug(); sound('locked'); wake(240); open = null
    if (scene) hang(`<b>${line}</b>`, null, 3200)
  }

  const steps = {
    tug,
    // The browser writes the file itself: nothing is sent.
    calendar() {
      const file = URL.createObjectURL(new Blob([calendar(board, today, `${location.origin}/#scoreboard`)], { type: 'text/calendar;charset=utf-8' })), link = document.createElement('a')
      link.href = file; link.download = 'winorluck-result.ics'; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(file), 60_000)
      note.textContent = `Open the file to save the reminder for ${dayName(reminder(board, today))}.`
    }
  }
  act.addEventListener('click', event => steps[event.target.closest('button')?.dataset.do]?.())
  tag.hidden = true

  const duel = document.getElementById('contest')
  return {
    async scene(world) {
      const { vault } = await import('../3d/vault.js'), letters = { rising: 'r', cheap: 'c', profitable: 'p', calm: 'q' }
      const made = await vault({ tug, socket: month, moved: place }), locked = lockedName(board).match(/^(\S+ \S{3})\S* (\d+)$/)
      made.world = world
      made.set({ slots: slots.map(s => ({ month: s.month, next: s.next, scores: s.scores?.map(side) })), strategies: names.map(list => list.map(x => letters[x])), locked: [locked[1], locked[2]] })
      const w = waiting(board, today); made.days(w.days, w.label); made.above = act; world.add('vault', made); scene = made; wake = n => world.wake(n); root.classList.add('on')
      new IntersectionObserver((seen, watch) => { if (seen.some(x => x.isIntersecting)) { watch.disconnect(); made.begin(calm.matches); wake(400) } }, { threshold: 0.3 }).observe(root)
      if (duel) { const { duel: build } = await import('../3d/duel.js'); const table = await build(JSON.parse(duel.dataset.contest)); world.add('duel', table); duel.classList.add('on')
        new IntersectionObserver((seen, watch) => { if (seen.some(x => x.isIntersecting)) { watch.disconnect(); table.begin(); wake(400) } }, { threshold: 0.3 }).observe(duel)
      }
    }
  }
}
