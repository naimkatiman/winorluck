// Every sound of the site, made in the browser. Nothing is downloaded, and it stays silent until the visitor turns it on.
import { clamp, mix } from './math.js'

let audio = null, out = null, noise = null, on = false, last = {}
const scale = [0, 2, 4, 7, 9]
/** Step n of a five-note scale. Any mix of these notes sounds fine together. */
export const note = (n, base = 196) => base * 2 ** (Math.floor(n / 5) + scale[((n % 5) + 5) % 5] / 12)

function start() {
  audio = new AudioContext(); out = audio.createDynamicsCompressor(); out.threshold.value = -14; out.ratio.value = 6
  const volume = audio.createGain(); volume.gain.value = 0.55; out.connect(volume).connect(audio.destination)
  // A small, bright room.
  const room = audio.createConvolver(), length = audio.sampleRate * 0.9, echo = audio.createBuffer(2, length, audio.sampleRate)
  for (let c = 0; c < 2; c++) { const d = echo.getChannelData(c); for (let i = 0; i < length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 5 }
  room.buffer = echo; const wet = audio.createGain(); wet.gain.value = 0.16; out.connect(room).connect(wet).connect(audio.destination)
  noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
}
/** Not more often than every `gap` seconds, so that a hundred marbles don't become a hiss. */
const often = (name, gap) => { const t = audio.currentTime; if (t - (last[name] ?? -9) < gap) return false; last[name] = t; return true }
const place = pan => { const p = audio.createStereoPanner(); p.pan.value = clamp(pan, -0.9, 0.9); p.connect(out); return p }
function tone(hz, { wait = 0, long = 0.3, loud = 0.2, type = 'sine', to = hz, pan = 0, rise = 0.004 } = {}) {
  const t = audio.currentTime + wait, o = audio.createOscillator(), g = audio.createGain()
  o.type = type; o.frequency.setValueAtTime(hz, t); if (to !== hz) o.frequency.exponentialRampToValueAtTime(to, t + long)
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + rise); g.gain.exponentialRampToValueAtTime(0.0004, t + long)
  o.connect(g).connect(place(pan)); o.start(t); o.stop(t + long + 0.02)
}
function hiss(hz, { wait = 0, long = 0.05, loud = 0.2, q = 2, pan = 0 } = {}) {
  const t = audio.currentTime + wait, s = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain()
  s.buffer = noise; f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = q
  g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(0.0004, t + long)
  s.connect(f).connect(g).connect(place(pan)); s.start(t, Math.random() * 0.8, long + 0.02)
}
const chord = (steps, gap, o) => steps.forEach((n, i) => { tone(note(n, 261.6), { wait: i * gap, long: 0.55, loud: 0.17, type: 'triangle', ...o }); tone(note(n, 523.2), { wait: i * gap, long: 0.4, loud: 0.05, ...o }) })
const buzz = pattern => navigator.vibrate?.(pattern)

const sounds = {
  lever() { hiss(320, { long: 0.12, loud: 0.7, q: 1 }); tone(150, { to: 48, long: 0.24, loud: 0.5 }); for (let i = 0; i < 4; i++) hiss(2100 + i * 160, { wait: i * 0.035, long: 0.022, loud: 0.3, q: 5 }); buzz(25) },
  coin({ into }) { const [a, b] = into ? [1568, 2349] : [2093, 1397]; tone(a, { long: 0.12, loud: 0.09, type: 'triangle' }); tone(b, { wait: 0.07, long: 0.4, loud: 0.09, type: 'triangle' }); hiss(5200, { long: 0.03, loud: 0.12, q: 4 }) },
  /** Hands on the machine. A coin comes loose, finds its socket, falls in and rattles; the lever's teeth; the dial and the switch; marbles in the globe. */
  lift() { hiss(3000, { long: 0.03, loud: 0.16, q: 3 }); tone(880, { to: 1320, long: 0.09, loud: 0.05, type: 'triangle' }) },
  near() { if (often('near', 0.06)) { tone(1175, { long: 0.08, loud: 0.05, type: 'triangle' }); buzz(5) } },
  land({ into, hard }) { hiss(into ? 420 : 700, { long: 0.07, loud: 0.55 * hard, q: 1.4 }); tone(into ? 190 : 260, { to: 90, long: 0.1, loud: 0.2 * hard }); for (let i = 0; i < 3; i++) { const wait = 0.1 + i * 0.075 - i * i * 0.012, loud = 0.09 * hard * 0.55 ** i; tone(into ? 2349 : 2093, { wait, long: 0.09, loud, type: 'triangle' }); hiss(4600, { wait, long: 0.02, loud, q: 4 }) } },
  no() { tone(233, { long: 0.12, loud: 0.14, type: 'triangle' }); tone(196, { wait: 0.1, long: 0.2, loud: 0.14, type: 'triangle' }); buzz([12, 40, 12]) },
  ratchet({ at }) { if (often('ratchet', 0.02)) { hiss(1500 + at * 900, { long: 0.02, loud: 0.26, q: 6 }); tone(300 + at * 80, { to: 180, long: 0.03, loud: 0.07 }); buzz(4) } },
  switch({ on }) { hiss(on ? 2600 : 1900, { long: 0.022, loud: 0.4, q: 4 }); tone(on ? 420 : 320, { to: 160, long: 0.05, loud: 0.2 }); buzz(10) },
  rattle({ hard }) { if (often('rattle', 0.07)) for (let i = 0; i < 5; i++) { const wait = i * 0.028 + Math.random() * 0.02; tone(2400 + Math.random() * 1900, { wait, long: 0.05, loud: 0.022 + hard * 0.045 }); hiss(5200, { wait, long: 0.012, loud: 0.04 + hard * 0.08, q: 6 }) } },
  glass() { tone(1760, { long: 0.6, loud: 0.07 }); tone(4730, { long: 0.25, loud: 0.02 }) },
  peg({ pan }) { if (often('peg', 0.028)) hiss(mix(3400, 5600, Math.random()), { long: 0.016, loud: 0.09, q: 7, pan }) },
  /** A marble plays the note of the slot it lands in: common results are low, rare ones are high. */
  marble({ bin, bins, beat }) {
    if (!often('marble', 0.022)) return
    const hz = note(bin, 261.6), pan = bin / bins * 1.5 - 0.75
    tone(hz, { long: beat ? 0.6 : 0.3, loud: beat ? 0.15 : 0.085, pan }); tone(hz * 2.76, { long: 0.07, loud: 0.035, pan }); if (beat) tone(hz * 2, { long: 0.45, loud: 0.05, pan })
  },
  verdict({ kind }) {
    if (kind === 'won') chord([0, 2, 3, 5, 7, 8], 0.085)
    else if (kind === 'unproven') chord([0, 2, 3, 4], 0.11)
    else if (kind === 'luck') { chord([3, 2], 0.17); tone(196, { wait: 0.36, to: 233, long: 0.4, loud: 0.14, type: 'triangle' }) }
    else { tone(233, { long: 0.3, loud: 0.17, type: 'triangle' }); tone(208, { wait: 0.24, long: 0.3, loud: 0.17, type: 'triangle' }); tone(185, { wait: 0.48, to: 118, long: 0.75, loud: 0.2, type: 'triangle' }) }
    buzz(kind === 'behind' ? [30, 60, 90] : [15, 40, 15])
  },
  /** The ride as a melody: the further ahead of the market, the higher the note. `lead` counts doublings. */
  ride({ lead }) { if (often('ride', 0.03)) { const hz = note(Math.round(lead * 7) + 5, 196); tone(hz, { long: 0.34, loud: 0.13, type: 'triangle' }); tone(hz * 2, { long: 0.16, loud: 0.03 }) } },
  /** A post in the tank: its height is its note. */
  post({ lead }) { if (often('post', 0.05)) { const hz = note(Math.round(lead * 2.2) + 9, 196); tone(hz, { long: 0.5, loud: 0.13 }); tone(hz * 3.01, { long: 0.12, loud: 0.03 }) } },
  /** Something breaks through the water. */
  splash({ hard }) { if (!often('splash', 0.06)) return; hiss(700 + hard * 500, { long: 0.22 + hard * 0.2, loud: 0.12 + hard * 0.22, q: 0.7 }); hiss(2600, { wait: 0.05, long: 0.16, loud: 0.05 + hard * 0.08, q: 0.9 }); tone(320, { to: 760, wait: 0.09, long: 0.07, loud: 0.05 }); tone(420, { to: 990, wait: 0.17, long: 0.06, loud: 0.035 }) },
  /** A fall: a whistle that sinks as far as the money did, then a thud. */
  falling({ share }) { if (often('falling', 0.035)) tone(1150 * 2 ** (-share * 2.4), { long: 0.09, loud: 0.09, type: 'triangle' }) },
  thud({ hard }) { tone(110, { to: 38, long: 0.3 + hard * 0.2, loud: 0.3 + hard * 0.35 }); hiss(260, { long: 0.14, loud: 0.3 + hard * 0.5, q: 0.8 }); buzz(Math.round(hard * 110)) },
  /** A heavy door that rattles and stays shut. */
  locked() { for (let i = 0; i < 5; i++) { hiss(500 + (i % 2) * 260, { wait: i * 0.085, long: 0.06, loud: 0.5 - i * 0.07, q: 2 }); tone(92, { wait: i * 0.085, to: 70, long: 0.08, loud: 0.3 - i * 0.04 }) } tone(1320, { wait: 0.5, long: 0.3, loud: 0.06 }); buzz([20, 40, 20, 40, 30]) },
  // The long roll. Every toy has its own sound; together they make a melody.
  bell() { if (often('bell', 0.12)) for (const [k, loud, long] of [[1, 0.13, 1.3], [2.76, 0.05, 0.7], [5.4, 0.025, 0.3]]) tone(1046 * k, { long, loud }) },
  bar({ n, pan = 0 }) { if (often('bar', 0.045)) { const hz = note(12 - n % 11, 261.6); tone(hz, { long: 0.36, loud: 0.12, pan }); tone(hz * 3.93, { long: 0.08, loud: 0.035, pan }) } },
  clack() { if (often('clack', 0.1)) { hiss(900, { long: 0.05, loud: 0.5 }); tone(190, { to: 120, long: 0.1, loud: 0.22 }) } },
  flap({ n = 0 }) { if (often('flap', 0.05)) { hiss(1500, { long: 0.05, loud: 0.25, q: 1 }); tone(note(7 + n * 2, 261.6), { long: 0.3, loud: 0.09, type: 'triangle' }) } },
  lamp() { if (often('lamp', 0.1)) { hiss(3200, { long: 0.02, loud: 0.25, q: 5 }); tone(note(12, 261.6), { wait: 0.03, long: 0.5, loud: 0.07 }) } },
  swirl() { if (often('swirl', 0.3)) for (let i = 0; i < 7; i++) tone(note(10 - i, 261.6), { wait: i * (0.085 - i * 0.006), long: 0.16, loud: 0.07, type: 'triangle' }) },
  loop() { if (often('loop', 0.2)) tone(330, { to: 990, long: 0.32, loud: 0.09, type: 'triangle' }) },
  gears() { if (often('gears', 0.2)) for (let i = 0; i < 7; i++) hiss(2000 + (i % 2) * 500, { wait: i * (0.04 + i * 0.008), long: 0.018, loud: 0.26, q: 6 }) },
  cup() { hiss(2600, { long: 0.03, loud: 0.3, q: 4 }); chord([0, 2, 4, 5, 7, 10], 0.075); buzz([12, 40, 12]) },
  /** The marble shoots back up to the machine. */
  launch() { hiss(500, { long: 0.5, loud: 0.3, q: 0.7 }); tone(150, { to: 1200, long: 2, loud: 0.09, type: 'triangle' }) },
  right() { chord([3, 5, 7], 0.08) }, wrong() { tone(196, { long: 0.2, loud: 0.2, type: 'triangle' }); tone(147, { wait: 0.16, long: 0.45, loud: 0.22, type: 'triangle' }) },
  dice() { for (let i = 0; i < 6; i++) hiss(700 + Math.random() * 900, { wait: i * (0.05 + i * 0.012), long: 0.04, loud: 0.45 - i * 0.05 }) },
  /** One line of the ticket printer, and the paper that is torn off. */
  print({ line }) { hiss(1500 + (line % 3) * 240, { long: 0.05, loud: 0.34, q: 3 }); hiss(4200, { wait: 0.012, long: 0.03, loud: 0.12, q: 5 }); tone(line % 2 ? 98 : 110, { long: 0.055, loud: 0.12, type: 'square' }) },
  tear() { for (let i = 0; i < 11; i++) hiss(2100 + i * 330 + Math.random() * 500, { wait: i * 0.015, long: 0.028, loud: 0.42 - i * 0.022, q: 1.6 }); buzz(18) },
  tap() { if (often('tap', 0.04)) { tone(620, { to: 420, long: 0.05, loud: 0.12 }); hiss(2600, { long: 0.014, loud: 0.1 }) } },
  hello() { chord([0, 2, 5], 0.07) }
}
/** Plays a sound if the visitor wants sound. Safe to call from anywhere, at any time. */
export function sound(name, options = {}) { if (on && audio?.state === 'running' && !document.hidden && (audio.currentTime || name === 'hello')) try { sounds[name]?.(options) } catch (error) { console.warn('No sound:', error.message) } }
/** Turns sound on or off. Browsers only allow this after a click or a tap. */
export async function toggle(yes = !on) {
  on = yes
  if (on) { if (!audio) start(); await audio.resume(); sound('hello') } else await audio?.suspend()
  return on
}
