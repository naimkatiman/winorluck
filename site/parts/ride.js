// The ride: one clock for the slider, the play button, dragging and the 3D scene.
import { find, rideAt } from '../view.js'
import { sound } from '../3d/sound.js'

export function mount(page) {
  const $ = id => document.getElementById(id), root = $('ride'), slider = $('ride-time'), play = $('ride-play'), stage = root.querySelector('[data-stage]'), mark = $('ride-mark')
  const { results } = page, first = Math.floor(results.from / 100) + 0.5
  let track = null, line = [], at = -1, playing = false, timer = 0
  const last = () => line.length - 1, timeOf = i => i >= last() ? Math.floor(results.through / 100) + (results.through % 100) / 12 - first : i / 2
  const nearest = t => { const i = Math.min(last(), Math.round(t * 2)); return i === last() - 1 && timeOf(last()) - t < t - timeOf(i) ? last() : i }

  function show(i, force) {
    if (i === at && !force) return
    if (at >= 0 && i !== at) sound('ride', { lead: line[i] })
    at = i; const now = rideAt(results, line, i)
    $('ride-year').textContent = now.year; $('ride-times').textContent = now.times; $('ride-times').className = now.side
    track?.label(now.times, now.side)
    slider.value = i; slider.setAttribute('aria-valuetext', now.spoken); root.style.setProperty('--at', timeOf(i) / timeOf(last()))
  }
  const button = yes => { if (yes === playing) return; playing = yes; play.classList.toggle('on', yes); play.setAttribute('aria-label', yes ? 'Pause the ride' : 'Play the ride') }
  const stop = () => { clearInterval(timer); track?.play(false); button(false) }
  const go = i => { stop(); show(i); track?.go(timeOf(i)); page.world?.wake() }
  slider.addEventListener('input', () => go(+slider.value))
  play.addEventListener('click', () => {
    if (playing) return stop()
    button(true)
    if (track && !page.calm.matches) return track.play()
    let i = at >= last() ? 0 : at // without 3D the marker moves on the chart
    clearInterval(timer); timer = setInterval(() => { show(i); track?.go(timeOf(i)); page.world?.wake(); if (i++ >= last()) stop() }, 160)
  })

  // Dragging the landscape. Vertical swipes still scroll the page (touch-action in the stylesheet).
  let grab = null
  stage.addEventListener('pointerdown', event => {
    if (!track || event.button || page.calm.matches) return
    grab = { x: event.clientX, at: event.timeStamp, speed: 0, far: 0 }; stage.setPointerCapture(event.pointerId)
  })
  stage.addEventListener('pointermove', event => {
    if (!grab) return
    const dx = event.clientX - grab.x, dt = Math.max(1, event.timeStamp - grab.at); grab.far += Math.abs(dx)
    if (!grab.on) { if (grab.far < 4) return; grab.on = true; clearInterval(timer); button(false); track.grab(); root.classList.add('grabbed') }
    const years = -dx * track.perPixel(); track.pull(years); grab.speed = grab.speed * 0.7 + years / dt * 1000 * 0.3; grab.x = event.clientX; grab.at = event.timeStamp
  })
  const drop = event => { if (!grab) return; if (grab.on) track.let_go(event.timeStamp - grab.at > 80 ? 0 : grab.speed); grab = null; root.classList.remove('grabbed') }
  for (const name of ['pointerup', 'pointercancel']) stage.addEventListener(name, drop)

  const load = still => { const r = find(results, page.state).costs[page.state.costs]; line = r.line; slider.max = last(); track?.set(r.line, r.decades, still); show(Math.min(at < 0 ? last() : at, last()), true) }
  load()
  // The 3D ride shows the decades itself. Fold the list away before that, or every section below would jump up when it arrives.
  if (document.createElement('canvas').getContext('webgl2')) root.classList.add('soon')
  return {
    off() { root.classList.remove('soon') },
    change() { load(page.calm.matches); page.world?.wake() },
    async scene(world) {
      const { ride } = await import('../3d/ride.js')
      const made = await ride({ results, on: { time: t => show(nearest(t)), stop: () => button(false), near: yes => root.classList.toggle('riding', yes) } })
      track = made; load(true); // paints the flag too
      world.add('ride', made); world.wake(); root.classList.add('on3d')
    }
  }
}
