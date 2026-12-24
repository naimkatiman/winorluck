// The end of the page and the long roll: one marble that rolls from the machine down the whole page into a cup.
// Without 3D, or when the visitor wants less motion, there is no marble and the button simply goes back up.
export function mount(page) {
  const root = document.getElementById('end'), again = root.querySelector('.e-again'), links = new Map([...document.querySelectorAll('#menu a')].map(a => [a.hash.slice(1), a]))
  let roll = null
  // Back at the machine, the keyboard starts at the choices again.
  const home = () => document.querySelector('.ideas input')?.focus({ preventScroll: true })
  again.hidden = false
  again.addEventListener('click', () => { if (roll && !page.calm.matches) roll.up(); else { scrollTo(0, 0); home() } })
  page.calm.addEventListener('change', () => { if (roll) root.classList.toggle('on', !page.calm.matches) })
  return {
    off() { root.classList.remove('on') },
    async scene(world) {
      if (!world.over || page.calm.matches) return
      root.classList.add('on') // makes room for the stage
      const { createRoll } = await import('../3d/roll.js')
      roll = await createRoll(world, {
        passed(id) { links.get(id)?.classList.add('lit') },
        home
      })
      await world.over(roll)
    }
  }
}
