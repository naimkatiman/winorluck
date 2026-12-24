// The guessing game on the page. Works with flat charts; the 3D scene takes over when it is ready. No score is stored.
import { mixName } from '../view.js'
import { deal, outcome, rounds } from './guess-logic.js'
import { chart, inWords } from './guess-view.js'
import { sound } from '../3d/sound.js'

export function mount({ results, calm }) {
  const root = document.getElementById('guess'), ask = root.querySelector('.ask'), cards = root.querySelector('.cards'), act = root.querySelector('.act')
  let game, marks = [], at = 0, score = 0, state = 'ask', scene = null, picked = 0, wake = () => {}
  const letter = i => 'AB'[i], round = () => game[at], name = r => mixName(r.ideas) + (r.exit ? ', with safety exit' : ''), say = (title, text) => { const html = `<h2>${title}</h2><p>${text}</p>`; if (ask.innerHTML !== html) ask.innerHTML = html }
  const button = (id, words, main) => `<button type="button" data-do="${id}"${main ? ' class="main"' : ''}>${words}</button>`
  // The keyboard follows the game, but the game never takes the focus from another part of the page.
  let inside = false
  const hold = () => { inside = root.contains(document.activeElement) }
  const focus = (box, selector) => { if (inside && (document.activeElement === document.body || root.contains(document.activeElement))) (selector ? box.querySelector(selector) : box)?.focus({ preventScroll: true }) }

  function show() {
    const r = round(), told = state === 'told'
    root.dataset.state = state
    cards.innerHTML = state === 'end' ? '' : r.lines.map((line, i) => `<button type="button" data-side="${i}"${told ? ' disabled' : ''} class="${told ? (i === r.real ? 'real' : 'fake') : ''}" aria-label="${letter(i)} is real. Line ${letter(i)} ${inWords(line)}">${chart(r.lines, i)}<b>${told ? (i === r.real ? mixName(r.ideas) : 'Coin flips') : `${letter(i)}<span> is real</span>`}</b></button>`).join('')
    if (state === 'ask') { say('Which one is a real strategy?', at ? `Round ${at + 1} of ${rounds}. The other is coin flips.` : 'The other is just coin flips.'); act.innerHTML = '' }
    if (told) {
      const right = picked === r.real
      say(right ? `Right! ${letter(r.real)} is real` : `No, ${letter(r.real)} is real`, `<span class="who">${letter(r.real)} is the strategy “${name(r)}”. </span>${letter(1 - r.real)} is a random walk: coin flips.`)
      act.innerHTML = `<span class="tally"><span class="lamps" aria-hidden="true">${Array.from({ length: rounds }, (_, i) => `<i class="${i > at ? '' : marks[i] ? 'yes' : 'no'}"></i>`).join('')}</span>${score} right so far</span>${button('next', at === rounds - 1 ? 'See your score' : 'Next round', true)}`
    }
    if (state === 'end') {
      const o = outcome(score)
      say(o.title, `${o.note} ${score > 3 ? 'Was it skill? Play again.' : 'You can’t see skill in a chart.'}`)
      act.innerHTML = button('again', 'Play again', true) + button('share', 'Share') + '<a href="#try">Test it in the machine</a>' + '<span class="note" role="status"></span>'
    }
  }
  const start = () => {
    game = deal(results, Math.floor(Math.random() * 2 ** 31)); at = score = 0; state = 'ask'; show(); scene?.reset(); play()
  }
  // Long names go on two lines of the flag.
  const flag = r => { const all = mixName(r.ideas), cut = all.length > 18 ? all.lastIndexOf(' + ') : -1; return cut > 0 ? [all.slice(0, cut), all.slice(cut + 1)] : [all] }
  const play = () => { scene?.round(round(), at, flag(round()), round().exit ? 'with safety exit' : ''); wake() }
  const tell = () => { state = 'told'; show(); sound(picked === round().real ? 'right' : 'wrong'); focus(act, '.main') }
  function pick(side) {
    if (state !== 'ask') return
    hold(); state = 'wait'; root.dataset.state = state; picked = side; const right = side === round().real; if (right) score++
    marks[at] = right
    sound('dice')
    if (scene) { scene.reveal(side, right, score, calm.matches); wake() } else tell()
  }
  const steps = {
    next() { if (at < rounds - 1) { at++; state = 'ask'; show(); play(); focus(cards, 'button') } else { state = 'end'; show(); scene?.finish(); wake(240); focus(ask) } },
    again() { start(); focus(cards, 'button') },
    async share() {
      const text = outcome(score).share, url = `${location.origin}/#guess`, note = act.querySelector('.note')
      if (navigator.share) return navigator.share({ text, url }).catch(() => {})
      try { await navigator.clipboard.writeText(`${text} ${url}`); note.textContent = 'Copied. Paste it anywhere.' } catch { note.textContent = url }
    }
  }
  root.addEventListener('click', event => {
    const b = event.target.closest('button'); if (!b) return
    hold(); if (b.dataset.side) pick(Number(b.dataset.side)); else steps[b.dataset.do]?.()
  })
  start()

  return {
    async scene(world) {
      const { guess } = await import('../3d/guess.js'), made = await guess({ pick, told: tell, from: Math.floor(results.from / 100), to: Math.floor(results.through / 100) })
      world.add('guess', made); wake = n => world.wake(n)
      // The mountains grow when the visitor arrives.
      const begin = () => { scene = made; root.classList.add('on'); if (state === 'end') scene.finish(); else { play(); if (state === 'told') { state = 'ask'; if (picked === round().real) score--; pick(picked) } } }
      new IntersectionObserver((seen, watch) => { if (seen.some(x => x.isIntersecting)) { watch.disconnect(); begin() } }, { threshold: 0.15 }).observe(root)
    }
  }
}
