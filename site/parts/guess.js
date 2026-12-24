// The guessing game on the page. Works with flat charts; the 3D scene takes over when it is ready. No score is stored.
import { mixName } from '../view.js'
import { deal, outcome, rounds } from './guess-logic.js'
import { chart, inWords } from './guess-view.js'
import { picture } from './guess-picture.js'
import { sound } from '../3d/sound.js'

const fooled = ['Fooled by a coin!', 'The coin got you!', 'Lucky coin, wasn’t it?', 'Coins are good at this!', 'Five times a coin!']
/** 196307 is the start of July 1963, 202610 the end of October 2026. */
const year = (month, end) => Math.floor(month / 100) + (month % 100 - (end ? 0 : 1)) / 12

export function mount({ results, calm }) {
  const root = document.getElementById('guess'), ask = root.querySelector('.ask'), cards = root.querySelector('.cards'), act = root.querySelector('.act')
  let game, marks = [], at = 0, score = 0, state = 'ask', scene = null, picked = 0, wake = () => {}
  const letter = i => 'AB'[i], round = () => game[at], name = r => mixName(r.ideas) + (r.exit ? ', with safety exit' : ''), say = (title, text) => { const html = `<h2>${title}</h2><p>${text}</p>`; if (ask.innerHTML !== html) ask.innerHTML = html }
  const button = (id, words, main) => `<button type="button" data-do="${id}"${main ? ' class="main"' : ''}>${words}</button>`
  const tally = words => `<span class="tally"><span class="lamps" aria-hidden="true">${Array.from({ length: rounds }, (_, i) => `<i class="${marks[i] === undefined ? i === at && state !== 'end' ? 'now' : '' : marks[i] ? 'yes' : 'no'}"></i>`).join('')}</span>${words}</span>`
  // The keyboard follows the game, but the game never takes the focus from another part of the page.
  let inside = false
  const hold = () => { inside = root.contains(document.activeElement) }
  const focus = (box, selector) => { if (inside && (document.activeElement === document.body || root.contains(document.activeElement))) (selector ? box.querySelector(selector) : box)?.focus({ preventScroll: true }) }

  function show() {
    const r = round(), told = state === 'told'
    root.dataset.state = state
    cards.innerHTML = state === 'end' ? '' : r.lines.map((line, i) => `<button type="button" data-side="${i}"${told ? ' disabled' : ''} class="${told ? (i === r.real ? 'real' : 'fake') : ''}" aria-label="${letter(i)} is real. Line ${letter(i)} ${inWords(line)}">${chart(r.lines, i)}<b>${told ? (i === r.real ? mixName(r.ideas) : 'Coin flips') : `${letter(i)}<span> is real</span>`}</b></button>`).join('')
    if (state === 'ask') { say('Which one is <span class="more">a </span>real<span class="more"> strategy</span>?', 'The other is just coin flips. White means ahead of the market.'); act.innerHTML = tally(`Round ${at + 1} of ${rounds}`) }
    if (told) {
      const right = picked === r.real, real = `${letter(r.real)} is “${name(r)}”.`
      say(right ? `Right! ${letter(r.real)} is real` : fooled[marks.filter(x => x === false).length - 1], right ? `${real} ${letter(1 - r.real)} is only coin flips.` : `${letter(1 - r.real)} is only coin flips. The real one is ${letter(r.real)}: “${name(r)}”.`)
      act.innerHTML = tally(`${score} right so far`) + button('next', at === rounds - 1 ? 'See your score' : 'Next round', true)
    }
    if (state === 'end') {
      const o = outcome(score)
      say(`<span>${o.title}.</span> ${o.rank}`, `${o.against} ${score > 3 ? 'Can you do it again?' : 'You can’t see skill in a chart.'}`)
      act.innerHTML = button('share', 'Share my score', true) + button('again', 'Play again') + '<a href="#try">Test a strategy</a><span class="note" role="status"></span>'
    }
  }
  const start = () => {
    game = deal(results, Math.floor(Math.random() * 2 ** 31)); marks = []; at = score = 0; state = 'ask'; show(); scene?.reset(); play()
  }
  const play = () => { scene?.round(round(), at); wake() }
  const tell = () => { state = 'told'; show(); sound(picked === round().real ? 'right' : 'wrong'); focus(act, '.main') }
  function pick(side) {
    if (state !== 'ask') return
    hold(); state = 'wait'; root.dataset.state = state; picked = side; const right = side === round().real; if (right) score++
    marks[at] = right; scene?.hover(null)
    sound('coin', { into: true })
    if (scene) { scene.reveal(side, right, score, calm.matches); wake() } else tell()
  }
  const steps = {
    next() { if (at < rounds - 1) { at++; state = 'ask'; show(); play(); focus(cards, 'button') } else { state = 'end'; show(); scene?.finish(); wake(240); focus(ask) } },
    again() { start(); focus(cards, 'button') },
    async share() {
      const o = outcome(score), url = `${location.origin}/#guess`, text = `${o.share}\n${marks.map(x => x ? '●' : '○').join('')}`, note = act.querySelector('.note')
      wake(4); const photo = await picture(scene ? document.getElementById('world') : null, root.querySelector('.free'), o, marks).catch(() => null), files = photo ? [photo] : []
      if (navigator.share && matchMedia('(pointer: coarse)').matches) return navigator.share(files.length && navigator.canShare?.({ files }) ? { files, text: `${text}\n${url}` } : { text, url }).catch(() => {})
      if (photo) { const a = document.createElement('a'); a.href = URL.createObjectURL(photo); a.download = photo.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000) }
      try { await navigator.clipboard.writeText(`${text}\n${url}`); note.textContent = photo ? 'Picture saved, text copied.' : 'Copied. Paste it anywhere.' } catch { note.textContent = photo ? 'Picture saved.' : url }
    }
  }
  root.addEventListener('click', event => {
    const b = event.target.closest('button'); if (!b) return
    hold(); if (b.dataset.side) pick(Number(b.dataset.side)); else steps[b.dataset.do]?.()
  })
  // The real buttons lie over the ones in the scene: pointing at them, or reaching them with the keyboard, lights the toy.
  const lit = side => { if (state === 'ask') { scene?.hover(side); wake(40) } }
  for (const [name, on] of [['pointerover', true], ['pointerout', false], ['focusin', true], ['focusout', false]]) cards.addEventListener(name, event => { const b = event.target.closest('[data-side]'); if (b && event.pointerType !== 'touch') lit(on ? Number(b.dataset.side) : null) })
  start()

  return {
    async scene(world) {
      const { guess } = await import('../3d/guess.js'), made = await guess({ pick, told: tell, from: year(results.from), through: year(results.through, true) })
      world.add('guess', made); wake = n => world.wake(n)
      // The mountains grow when the visitor arrives.
      const begin = () => { scene = made; root.classList.add('on'); if (state === 'end') scene.finish(); else { play(); if (state === 'told') { state = 'ask'; if (picked === round().real) score--; pick(picked) } } }
      new IntersectionObserver((seen, watch) => { if (seen.some(x => x.isIntersecting)) { watch.disconnect(); begin() } }, { threshold: 0.15 }).observe(root)
    }
  }
}
