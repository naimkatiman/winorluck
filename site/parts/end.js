// The end of the page and the long roll: one marble that rolls from the machine down the whole page into a cup.
// Without 3D, or when the visitor wants less motion, there is no marble and the button simply goes back up.
export function mount(page) {
  const root = document.getElementById('end'), again = root.querySelector('.e-again'), next = root.querySelector('.e-next'), coins = [...root.querySelectorAll('[data-idea]')], ask = root.querySelector('.e-ask'), words = ask.textContent, links = new Map([...document.querySelectorAll('#menu a')].map(a => [a.hash.slice(1), a]))
  let roll = null
  // Back at the machine, the keyboard starts at the choices again.
  const home = () => document.querySelector('.ideas input')?.focus({ preventScroll: true })
  next.hidden = false
  const mark = () => { for (const coin of coins) coin.setAttribute('aria-pressed', page.state.mix.includes(coin.dataset.idea)) }; mark()
  // The last idea stays in: a strategy needs at least one.
  for (const coin of coins) coin.addEventListener('click', () => {
    const mix = coins.map(c => c.dataset.idea).filter(l => page.state.mix.includes(l) !== (l === coin.dataset.idea)).join('')
    ask.textContent = mix ? words : 'A strategy needs at least one idea.'
    if (mix) {
      document.getElementById('hint').textContent = ''
      const before = coin.getBoundingClientRect().top; page.set({ mix })
      if (!CSS.supports('overflow-anchor', 'auto')) scrollBy({ top: coin.getBoundingClientRect().top - before, behavior: 'instant' }) // the parts above may have changed their height
    } else { coin.classList.remove('no'); void coin.offsetWidth; coin.classList.add('no') }
  })
  again.addEventListener('click', () => { ask.textContent = words; if (roll && !page.calm.matches) roll.up(); else { scrollTo(0, 0); home() } })
  page.calm.addEventListener('change', () => { if (roll) root.classList.toggle('on', !page.calm.matches) })
  return {
    change() { mark(); ask.textContent = words },
    off() { root.classList.remove('on', 'landed') },
    async scene(world) {
      if (!world.over || page.calm.matches) return
      root.classList.add('on') // makes room for the stage
      const { createRoll } = await import('../3d/roll.js')
      roll = await createRoll(world, {
        passed(id) { links.get(id)?.classList.add('lit') },
        landed: yes => root.classList.toggle('landed', yes), home
      })
      await world.over(roll)
    }
  }
}
