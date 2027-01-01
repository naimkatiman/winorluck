// The visitor's own pick: kept in this browser and in a link. Nothing is sent anywhere.
import { calendar, idOf, isDay, isId, nameOf, pickHTML, pickLink, readPick, today } from './pick-logic.js'

export function mount(page) {
  const root = document.getElementById('pick'), $ = s => root.querySelector(s), mine = $('#pick-mine'), shared = $('#pick-shared'), note = $('.p-note')
  // The page knows the dates. The scores of all 30 mixes are only downloaded for a visitor who has a pick.
  let board = JSON.parse(document.getElementById('scoreboard').dataset.board), scores = null
  const linked = readPick(location.search, board)

  // Without storage (a private window, or blocked) the pick lives until the page closes, and its link still works.
  const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } }, set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true } catch { return false } } }
  const saved = store.get('pick'), total = store.get('picks')
  let pick = saved && isId(saved.id) && isDay(saved.date, board) ? { id: saved.id, date: saved.date } : null, count = Number.isInteger(total) && total > 0 ? total : pick ? 1 : 0
  const link = () => `${location.origin}/${pickLink(pick)}#pick`

  function show() {
    mine.hidden = !pick; $('.p-kept').hidden = !pick
    if (pick) mine.innerHTML = ready ? pickHTML(board, { ...pick, number: count }, true) : waiting('Your pick', pick)
    if (linked && !(pick?.id === linked.id && pick.date === linked.date)) { shared.innerHTML = ready ? pickHTML(board, linked, false) : waiting('The pick in this link', linked); shared.hidden = false } else shared.hidden = true
    change()
  }
  let ready = false, words = 'Loading the scores…'
  const waiting = (title, { id }) => `<h3>${title}: ${nameOf(id)}</h3><p>${words}</p>`
  function load() {
    scores ??= fetch('/scoreboard.json').then(r => { if (!r.ok) throw Error(r.status); return r.json() }).then(full => { board = full; ready = true }).catch(error => { console.error('pick', error); scores = null; words = 'The scores could not be loaded. Please refresh the page.' }).then(show)
  }
  function change() {
    const id = idOf(page.state), same = pick?.id === id
    $('#pick-now').textContent = nameOf(id); $('#pick-now').parentElement.hidden = same
    $('[data-do=lock]').hidden = same; $('[data-do=lock]').textContent = pick ? 'Lock this one instead' : 'Lock it today'
  }
  const does = {
    lock() {
      if (pick && !confirm(`Your pick is ${nameOf(pick.id)}. Replace it? The new one starts from zero.`)) return
      pick = { id: idOf(page.state), date: today() }; count++
      const kept = store.set('pick', pick) && store.set('picks', count)
      load(); show(); note.textContent = kept ? 'Locked. Come back to this page to see how it does.' : 'Locked, but this browser does not keep it. Copy the link to find it again.'
      mine.focus({ preventScroll: true })
    },
    async copy() { try { await navigator.clipboard.writeText(link()); note.textContent = 'Link copied.' } catch { note.textContent = link() } },
    remind() {
      const file = URL.createObjectURL(new Blob([calendar(pick, board, link())], { type: 'text/calendar;charset=utf-8' })), a = Object.assign(document.createElement('a'), { href: file, download: 'winorluck-pick.ics' })
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(file), 60_000)
      note.textContent = 'Open the file to save the reminders.'
    },
    // The count stays, because a removed pick was still a try.
    remove() { if (!confirm('Remove your pick from this browser?')) return; pick = null; store.set('pick', null); show(); note.textContent = 'Your pick is removed.'; $('[data-do=lock]').focus({ preventScroll: true }) }
  }
  root.addEventListener('click', event => { const name = event.target.closest('button')?.dataset.do; if (name) { note.textContent = ''; does[name]() } })
  root.hidden = false; if (pick || linked) load(); show()
  return { change }
}
