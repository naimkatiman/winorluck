// The ticket: printed after the verdict, opened as a card that can be shared, saved or linked. Works without 3D.
// Nothing is sent anywhere: the picture is drawn here, and only the visitor's own share menu sees it.
import { readState, writeState } from '../view.js'
import { say, ticket } from './ticket-logic.js'
import { canvasOf, drawPicture, paperOf, ready } from './ticket-art.js'

const button = (name, text, kind = '') => `<button type="button" data-do="${name}"${kind && ` class="${kind}"`}>${text}</button>`

export function mount(page) {
  // Both parts are made here because they need JavaScript anyway.
  const stub = Object.assign(document.createElement('div'), { id: 'ticket', hidden: true })
  stub.innerHTML = '<button type="button" aria-haspopup="dialog"><span class="peek"></span><b>Your ticket</b></button>'
  document.getElementById('verdict').after(stub)
  const card = Object.assign(document.createElement('dialog'), { id: 'ticket-card' })
  card.setAttribute('aria-labelledby', 'ticket-name'); card.setAttribute('aria-describedby', 'ticket-words')
  card.innerHTML = `<div class="room"><div class="sheet"><i class="shade"></i><div class="art" aria-hidden="true"></div><i class="gloss"></i></div>
<div class="side"><h2 id="ticket-name" tabindex="-1">Your ticket</h2><p id="ticket-words" class="hide"></p>
<div class="do">${button('share', 'Share', 'main')}${button('save', 'Save picture')}${button('copy', 'Copy link')}${button('again', 'Pull again')}</div><p class="note" role="status"></p></div></div>
<button type="button" class="shut" data-do="shut" aria-label="Close"><i></i></button>`
  document.body.append(card)
  const opener = stub.firstChild, sheet = card.querySelector('.sheet'), art = card.querySelector('.art'), note = card.querySelector('.note'), act = name => card.querySelector(`[data-do=${name}]`)
  let now = '', turn = 0, soon = 0, drafted = null, small = null, facts = null, link = '', file = null, leaving = null

  // Can this browser hand a picture to other apps? If it can't share at all, copying the link comes first.
  const shares = !!navigator.share
  if (!shares) { act('share').remove(); act('copy').classList.add('main'); act('copy').parentElement.prepend(act('copy')) }

  /** The small ticket of the strategy that is chosen now. */
  function draft() {
    const key = writeState(page.state)
    if (drafted?.key !== key) drafted = { key, done: ready().then(pictures => { const facts = ticket(page.results, readState(key), location.host); return { facts, small: paperOf(facts, pictures, 530) } }).catch(error => { drafted = null; throw error }) }
    return drafted.done
  }

  /** Called whenever the verdict appears or disappears. */
  async function told(open) {
    const key = open ? writeState(page.state) + !!page.hero : ''
    // The next ticket is drawn while nothing moves, so that the verdict doesn't wait for it.
    clearTimeout(soon); if (!open) soon = setTimeout(() => { if (!page.hero?.busy()) draft().catch(() => {}) }, 700)
    if (key === now) return
    now = key; const job = ++turn
    if (!open) { stub.hidden = true; page.hero?.ticket?.clear(); return }
    let made; try { made = await draft() } catch { return } // without its pictures there is no ticket
    if (job !== turn) return
    facts = made.facts; small = made.small; link = `${location.origin}/${writeState(page.state)}`; file = null
    if (page.hero?.ticket) { page.hero.ticket.take = fly; page.hero.ticket.print(small, page.calm.matches ? 'still' : ''); page.world?.wake() }
    const thumb = canvasOf(264, 339); thumb.getContext('2d', { willReadFrequently: true }).drawImage(small, 0, 0, 264, 339); stub.querySelector('.peek').replaceChildren(thumb); stub.hidden = false
  }

  /** The picture as a file, made once. It must be ready before a click, because browsers only share right after one. */
  const picture = () => file ??= ready().then(p => new Promise((yes, no) => drawPicture(facts, p).toBlob(b => b ? yes(new File([b], `winorluck-${facts.id}.png`, { type: 'image/png' })) : no(Error('No picture')), 'image/png'))).catch(error => { file = null; throw error })

  /** Opens the card. `from`: where the small ticket is on the screen { x, y, wide, turn }. */
  function show(from) {
    if (card.open || !facts) return
    // It flies in as the small drawing. The sharp one takes its place when it has landed.
    const mine = facts, moves = from && !page.calm.matches, sharp = () => ready().then(pictures => { if (card.open && facts === mine) { art.replaceChildren(paperOf(mine, pictures, Math.min(1060, Math.max(640, Math.ceil(sheet.offsetWidth * devicePixelRatio))))); if (shares) setTimeout(() => { if (card.open) picture().catch(() => {}) }, 350) } })
    art.replaceChildren(small); card.querySelector('#ticket-words').textContent = say(facts); note.textContent = ''
    leaving = null; card.classList.remove('leaving'); card.showModal(); card.querySelector('h2').focus({ preventScroll: true })
    if (moves) {
      const b = sheet.getBoundingClientRect(), x = from.x - b.left - b.width / 2, y = from.y - b.top - b.height / 2, s = from.wide / b.width
      sheet.animate([
        { transform: `perspective(1600px) translate(${x}px,${y}px) rotate(${from.turn}rad) scale(${s})`, easing: 'cubic-bezier(.3,.1,.3,1)' },
        { transform: `perspective(1600px) translate(${x * 0.3}px,${y * 0.3 - 40}px) rotate(${-from.turn * 0.6 - 0.05}rad) rotateX(16deg) rotateY(-26deg) scale(${s + (1 - s) * 0.68})`, offset: 0.5, easing: 'cubic-bezier(.2,.6,.3,1)' },
        { transform: 'perspective(1600px) rotate(.012rad) rotateY(4deg) scale(1.025)', offset: 0.8, easing: 'ease-in-out' },
        { transform: 'perspective(1600px)' }
      ], { duration: 760 })
    }
    if (moves) setTimeout(sharp, 790); else sharp()
  }
  /** From the 3D scene: the four corners of the torn-off paper. */
  function fly(corners) {
    const at = corners.map(p => page.world.screen('machine', p.x, p.y, p.z)), [a, b, c, d] = at
    show({ x: (a[0] + b[0] + c[0] + d[0]) / 4, y: (a[1] + b[1] + c[1] + d[1]) / 4, wide: Math.hypot(b[0] - a[0], b[1] - a[1]), turn: Math.atan2(b[1] - a[1], b[0] - a[0]) })
  }
  function shut(then) {
    if (leaving) return
    leaving = () => { leaving = null; card.classList.remove('leaving'); card.close(); if (then) then(); else if (!stub.hidden) opener.focus({ preventScroll: true }) }
    if (page.calm.matches) return leaving()
    card.classList.add('leaving'); setTimeout(() => leaving?.(), 170)
  }

  const does = {
    shut: () => shut(),
    again: () => shut(() => { document.getElementById('try').scrollIntoView({ behavior: page.calm.matches ? 'auto' : 'smooth' }); document.getElementById('pull').focus({ preventScroll: true }); document.getElementById('pull').click() }),
    async share() {
      const text = `${facts.name}${facts.exit ? ', with safety exit' : ''}: luck did as well ${facts.spoken} of the time.`, data = { title: 'WinOrLuck', text, url: link }
      try {
        const files = [await picture()]
        await navigator.share(navigator.canShare?.({ ...data, files }) ? { ...data, files } : data)
      } catch (error) { if (error.name !== 'AbortError') note.textContent = 'Sharing did not work here. Save the picture or copy the link.' }
    },
    async save() {
      try {
        const url = URL.createObjectURL(await picture()); Object.assign(document.createElement('a'), { href: url, download: `winorluck-${facts.id}.png` }).click()
        setTimeout(() => URL.revokeObjectURL(url), 30_000); note.textContent = 'Picture saved.'
      } catch { note.textContent = 'The picture could not be made.' }
    },
    async copy() {
      try { await navigator.clipboard.writeText(link); note.textContent = 'Link copied.' } catch { note.textContent = link }
    }
  }
  card.addEventListener('click', event => { const name = event.target.closest('button')?.dataset.do; if (name) does[name](); else if (!event.target.closest('.sheet,.side')) shut() })
  card.addEventListener('cancel', event => { event.preventDefault(); shut() })
  opener.addEventListener('click', () => { const b = opener.querySelector('.peek').getBoundingClientRect(); show({ x: b.left + b.width / 2, y: b.top + b.width * 0.64, wide: b.width, turn: 0 }) })
  // The page behind the card stays where it is.
  for (const type of ['wheel', 'touchmove']) card.addEventListener(type, event => { if (card.scrollHeight <= card.clientHeight + 1 && !event.ctrlKey && !(event.touches?.length > 1)) event.preventDefault() }, { passive: false })
  // The card leans towards the pointer, and the light moves over it.
  card.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch' || page.calm.matches) return
    const b = sheet.getBoundingClientRect(), x = Math.max(-1, Math.min(1, (event.clientX - b.left) / b.width * 2 - 1)), y = Math.max(-1, Math.min(1, (event.clientY - b.top) / b.height * 2 - 1))
    sheet.style.setProperty('--x', x.toFixed(3)); sheet.style.setProperty('--y', y.toFixed(3))
  }, { passive: true })

  told(page.open)
  return { told }
}
