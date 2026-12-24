// Draws the ticket. One drawing for the paper in the machine, the card, the saved picture and the link previews.
import { bins } from '../3d/luck.js'

const ink = '#10223a', hot = '#d14a00', paper = '#fffcf3', soft = '#51627a', tau = Math.PI * 2
export const paperWidth = 1060, paperHeight = 1360, tear = 1322
const head = '"Outfit", system-ui, sans-serif', body = '"Inter", system-ui, sans-serif'
const coinFiles = 'rcpq'

let loaded
/** Loads the fonts and the coin pictures once. */
export const ready = () => loaded ??= Promise.all([
  ...[...coinFiles].map(async letter => { const image = new Image(); image.src = `/3d/coin-${letter}.webp`; await image.decode(); return [letter, image] }),
  document.fonts.load(`600 40px ${head}`).catch(() => {}), document.fonts.load(`500 40px ${body}`).catch(() => {}), document.fonts.load(`600 40px ${body}`).catch(() => {})
]).then(all => Object.fromEntries(all.slice(0, 4))).catch(error => { loaded = null; throw error })

/** Writes one line, smaller if it would be wider than `room`. Returns its width. */
function write(c, text, x, y, px, { font = head, weight = 600, colour = ink, align = 'left', room = Infinity, space = 0 } = {}) {
  const set = () => { c.font = `${weight} ${px}px ${font}`; c.letterSpacing = `${space * px}px` }
  set(); const wide = c.measureText(text).width
  if (wide > room) { px *= room / wide; set() }
  c.textAlign = align; c.textBaseline = 'alphabetic'; c.fillStyle = colour; c.fillText(text, x, y)
  const out = c.measureText(text).width; c.letterSpacing = '0px'; return out
}
const box = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r) }

/** The coins of the strategy, like a hand of cards. */
function hand(c, coins, pictures, x, y, size, step = 0.8) {
  coins.forEach((letter, i) => {
    c.save(); c.translate(x + size / 2 + i * size * step, y + size / 2); c.rotate((i - (coins.length - 1) / 2) * 0.09)
    c.shadowColor = 'rgba(16,34,58,.32)'; c.shadowBlur = size * 0.09; c.shadowOffsetY = size * 0.05
    const image = pictures[letter], fit = size / Math.max(image.width, image.height)
    c.drawImage(image, -image.width * fit / 2, -image.height * fit / 2, image.width * fit, image.height * fit); c.restore()
  })
  return size * (1 + step * (coins.length - 1))
}

/** The machine's window: every marble in its place, the flag, and the one number that matters. */
function window(c, t, x, y, w, h) {
  const rim = w * 0.017, unit = w / 972
  c.save()
  c.shadowColor = 'rgba(16,34,58,.28)'; c.shadowBlur = 26 * unit; c.shadowOffsetY = 10 * unit
  const shell = c.createLinearGradient(0, y, 0, y + h); shell.addColorStop(0, '#ff8a45'); shell.addColorStop(0.5, '#f4631a'); shell.addColorStop(1, '#d14a00')
  c.fillStyle = shell; box(c, x, y, w, h, 46 * unit); c.fill(); c.shadowColor = 'transparent'
  c.lineWidth = 3 * unit; c.strokeStyle = '#ffd08a'; box(c, x + rim, y + rim, w - rim * 2, h - rim * 2, 32 * unit); c.stroke(); c.clip()
  const l = x + rim + 7 * unit, r = x + w - rim - 7 * unit, top = y + rim, floor = y + h - rim, cell = (r - l) / bins, flagX = l + Math.min(bins - 0.12, Math.max(0.12, t.flag)) * cell
  const back = c.createLinearGradient(0, top, 0, floor); back.addColorStop(0, '#0f2743'); back.addColorStop(1, '#1c4266'); c.fillStyle = back; c.fillRect(x, top, w, floor - top)
  const zone = c.createLinearGradient(0, top, 0, floor); zone.addColorStop(0, 'rgba(230,80,20,.1)'); zone.addColorStop(1, 'rgba(230,80,20,.62)'); c.fillStyle = zone; c.fillRect(flagX, top, x + w - flagX, floor - top)
  c.fillStyle = 'rgba(207,233,248,.2)'; for (let i = 1; i < bins; i++) c.fillRect(l + i * cell - 1.5 * unit, floor - h * 0.5, 3 * unit, h * 0.5)

  // Marbles: the same piles as in the machine.
  const size = cell * 0.3, off = cell * 0.5 - size - 2 * unit, step = Math.min(Math.sqrt(4 * size * size - 4 * off * off), (h * 0.86) / 20), filled = Array(bins).fill(0)
  const skins = [['#ffffff', '#dcecf8', '#8fb4d2'], ['#ffb48a', '#ff6a1f', '#b73c00']]
  for (const m of [...t.list].sort((a, b) => a.beat - b.beat)) {
    const n = filled[m.bin]++, mx = l + (m.bin + 0.5) * cell + (n % 2 ? off : -off), my = floor - size - 2 * unit - n * step, [light, mid, dark] = skins[m.beat ? 1 : 0]
    const g = c.createRadialGradient(mx - size * 0.35, my - size * 0.42, size * 0.06, mx, my, size); g.addColorStop(0, light); g.addColorStop(0.45, mid); g.addColorStop(1, dark)
    c.fillStyle = 'rgba(6,18,34,.3)'; c.beginPath(); c.arc(mx + size * 0.12, my + size * 0.16, size, 0, tau); c.fill()
    c.fillStyle = g; c.beginPath(); c.arc(mx, my, size, 0, tau); c.fill()
    c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.ellipse(mx - size * 0.34, my - size * 0.42, size * 0.2, size * 0.13, -0.7, 0, tau); c.fill()
  }

  // The number stands over the thin end of the pile, where luck did as well.
  const from = l + cell * 7.75, room = r - from - 30 * unit, end = r - 34 * unit
  write(c, 'Luck did as well', end, top + 72 * unit, 52 * unit, { colour: '#fff', align: 'right', room })
  c.save(); c.shadowColor = 'rgba(4,14,28,.5)'; c.shadowOffsetY = 6 * unit; c.shadowBlur = 0
  write(c, t.share, end + 6 * unit, top + 264 * unit, 246 * unit, { colour: '#ff8a3c', align: 'right', room, space: -0.02 }); c.restore()
  write(c, 'of the time', end, top + 326 * unit, 52 * unit, { colour: '#fff', align: 'right', room })

  // The flag: where the strategy really stands.
  const near = Math.min(bins - 1, Math.floor(t.flag)), pile = Math.max(...filled.slice(Math.max(0, near - 1), near + 2)), high = Math.min(h * 0.93, Math.max(150 * unit, pile * step + 96 * unit)), limit = flagX > from - 8 * unit ? floor - top - 346 * unit : Infinity
  const tip = floor - Math.min(high, limit), side = t.flag > 6.6 && t.flag < 8 || t.flag > 14 ? -1 : 1, fw = 84 * unit, fh = 74 * unit
  c.fillStyle = 'rgba(4,14,28,.35)'; c.fillRect(flagX + 3 * unit, tip, 7 * unit, floor - tip)
  const pole = c.createLinearGradient(flagX - 4 * unit, 0, flagX + 4 * unit, 0); pole.addColorStop(0, '#fff3cf'); pole.addColorStop(1, '#b98624'); c.fillStyle = pole; c.fillRect(flagX - 4 * unit, tip, 8 * unit, floor - tip)
  c.beginPath(); c.arc(flagX, tip, 9 * unit, 0, tau); c.fillStyle = '#ffd77a'; c.fill()
  const cloth = c.createLinearGradient(flagX, 0, flagX + side * fw, 0); cloth.addColorStop(0, '#ff8a45'); cloth.addColorStop(1, '#ff6a13')
  c.beginPath(); c.moveTo(flagX + side * 4 * unit, tip + 8 * unit); c.quadraticCurveTo(flagX + side * fw * 0.5, tip + 10 * unit, flagX + side * fw, tip + fh * 0.55); c.quadraticCurveTo(flagX + side * fw * 0.5, tip + fh * 0.8, flagX + side * 4 * unit, tip + fh); c.closePath(); c.fillStyle = cloth; c.fill(); c.lineWidth = 3 * unit; c.strokeStyle = '#fff'; c.stroke()
  // One soft reflection in the glass.
  const shine = c.createLinearGradient(x, top, x + w * 0.3, top + h * 0.5); shine.addColorStop(0, 'rgba(255,255,255,.2)'); shine.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = shine; c.beginPath(); c.moveTo(x, top); c.lineTo(x + w * 0.36, top); c.quadraticCurveTo(x + w * 0.12, top + h * 0.2, x, top + h * 0.62); c.closePath(); c.fill()
  c.restore()
}

/** The outline: round corners above, a notch on both sides, and the torn edge below. */
function outline(c, w, h, notch, teeth) {
  const r = 46, bite = 27, wave = w / teeth
  c.beginPath(); c.moveTo(r, 0); c.lineTo(w - r, 0); c.quadraticCurveTo(w, 0, w, r); c.lineTo(w, notch - bite); c.arc(w, notch, bite, -Math.PI / 2, Math.PI / 2, true); c.lineTo(w, h)
  for (let i = teeth; i > 0; i--) { const x = i * wave; c.lineTo(x - wave * 0.18, h); c.arc(x - wave / 2, h, wave * 0.32, 0, Math.PI, true); c.lineTo(x - wave, h) }
  c.lineTo(0, notch + bite); c.arc(0, notch, bite, Math.PI / 2, -Math.PI / 2, true); c.lineTo(0, r); c.quadraticCurveTo(0, 0, r, 0); c.closePath()
}
const dash = (c, x0, y0, x1, y1) => { c.save(); c.setLineDash([2, 19]); c.lineCap = 'round'; c.lineWidth = 8; c.strokeStyle = '#c9c3b2'; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); c.restore() }

/** The paper alone, 1060 x 1360, with nothing around it. */
export function drawPaper(c, t, pictures) {
  const w = paperWidth, h = paperHeight, notch = 456
  c.save(); outline(c, w, h, notch, 22)
  const sheet = c.createLinearGradient(0, 0, w * 0.4, h); sheet.addColorStop(0, '#fffef9'); sheet.addColorStop(1, '#fbf5e6'); c.fillStyle = sheet; c.fill(); c.clip()
  const wide = hand(c, t.coins, pictures, 50, 48, 172)
  write(c, 'WinOrLuck', w - 60, 92, 44, { align: 'right' })
  if (t.exit) { c.fillStyle = '#e6eef5'; box(c, w - 60 - 270, 128, 270, 62, 31); c.fill(); write(c, 'With safety exit', w - 60 - 135, 170, 32, { align: 'center', font: body }) }
  write(c, t.name, 58, 296, 58, { colour: soft, room: w - 116 })
  write(c, t.verdict, 54, 408, 122, { room: w - 108, space: -0.02 })
  dash(c, 48, notch, w - 44, notch)
  window(c, t, 44, 496, 972, 556)
  write(c, t.marble, 58, 1104, 39, { font: body, weight: 500, colour: soft, room: w - 116 })
  write(c, t.lead, 58, 1178, 54, { room: w - 116 })
  write(c, `${t.costs} ${t.small}`, 58, 1236, 37, { font: body, weight: 500, colour: soft, room: w - 116 })
  write(c, t.site, 58, 1296, 40, { colour: hot })
  c.restore()
}

const sky = (c, w, h) => {
  c.fillStyle = '#62bdec'; c.fillRect(0, 0, w, h)
  const g = c.createRadialGradient(w * 0.62, h * 0.4, 0, w * 0.62, h * 0.4, Math.max(w, h) * 0.62); g.addColorStop(0, '#bfe6fa'); g.addColorStop(1, 'rgba(98,189,236,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h)
}
// Every context asks for `willReadFrequently`: these pictures are drawn once, and starting the graphics chip for them costs half a second.
export const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h })
export function paperOf(t, pictures, width = paperWidth) {
  const canvas = canvasOf(width, Math.round(width * paperHeight / paperWidth)), c = canvas.getContext('2d', { willReadFrequently: true })
  if (!c) return canvas
  c.scale(width / paperWidth, width / paperWidth); drawPaper(c, t, pictures); return canvas
}
/** Lays a sheet on the sky with a soft shadow. */
function lay(c, sheet, x, y, w, h, turn) {
  c.save(); c.translate(x, y); c.rotate(turn)
  c.shadowColor = 'rgba(5,40,74,.34)'; c.shadowBlur = 60; c.shadowOffsetX = 18; c.shadowOffsetY = 34; c.drawImage(sheet, -w / 2, -h / 2, w, h)
  c.shadowColor = 'rgba(5,40,74,.3)'; c.shadowBlur = 7; c.shadowOffsetX = 2; c.shadowOffsetY = 5; c.drawImage(sheet, -w / 2, -h / 2, w, h); c.restore()
}
/** The picture to save or share: 1200 x 1500. */
export function drawPicture(t, pictures) {
  const canvas = canvasOf(1200, 1500), c = canvas.getContext('2d', { willReadFrequently: true })
  sky(c, 1200, 1500); lay(c, paperOf(t, pictures), 600, 744, 1060, 1360, 0); return canvas
}
/** The link preview: 1200 x 630, the same ticket lying on its side. */
export function drawPreview(t, pictures) {
  const w = 1120, h = 548, cut = 520, sheet = canvasOf(w, h), s = sheet.getContext('2d', { willReadFrequently: true })
  s.save(); s.beginPath(); s.moveTo(36, 0); s.lineTo(cut - 22, 0); s.arc(cut, 0, 22, Math.PI, 0, true); s.lineTo(w - 36, 0); s.quadraticCurveTo(w, 0, w, 36); s.lineTo(w, h - 36); s.quadraticCurveTo(w, h, w - 36, h); s.lineTo(cut + 22, h); s.arc(cut, h, 22, 0, Math.PI, true); s.lineTo(36, h); s.quadraticCurveTo(0, h, 0, h - 36); s.lineTo(0, 36); s.quadraticCurveTo(0, 0, 36, 0); s.closePath()
  s.fillStyle = paper; s.fill(); s.clip()
  hand(s, t.coins, pictures, 38, 34, 122)
  if (t.exit) write(s, 'With safety exit', 42, 194, 27, { font: body, colour: hot })
  const y = t.exit ? 236 : 226, room = cut - 84
  write(s, t.name, 42, y, 42, { colour: soft, room })
  write(s, t.verdict, 40, y + 74, 76, { room, space: -0.02 })
  const at = t.lead.indexOf(' points a year') + ' points a year'.length
  write(s, t.lead.slice(0, at), 42, y + 136, 36, { room }); write(s, t.lead.slice(at + 1), 42, y + 178, 36, { room })
  write(s, 'WinOrLuck', 42, h - 74, 34, { colour: hot }); write(s, t.dated, 42, h - 36, 24, { font: body, weight: 500, colour: soft, room })
  dash(s, cut, 40, cut, h - 30); window(s, t, cut + 26, 28, w - cut - 56, h - 56); s.restore()
  const canvas = canvasOf(1200, 630), c = canvas.getContext('2d', { willReadFrequently: true }); sky(c, 1200, 630); lay(c, sheet, 600, 309, w, h, 0); return canvas
}
