// Pictures for the guessing game, drawn in the browser: torn cardboard, coin faces and wood grain. Nothing is downloaded.
import { T, mix, random } from './kit.js'

const canvas = (w, h, draw) => { const e = document.createElement('canvas'); e.width = w; e.height = h; draw(e.getContext('2d'), w, h); return e }
const texture = (picture, colour = true) => { const t = new T.CanvasTexture(picture); if (colour) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t }

/** The back of the fake: brown card, torn open so that you see the waves inside, held by tape. */
export function back() {
  const W = 1024, H = 900
  const jagged = (c, points, seed) => { const r = random(seed); c.beginPath(); points.forEach(([x, y], i) => { const [a, b] = points[(i + 1) % points.length], n = Math.ceil(Math.hypot(a - x, b - y) / 13); for (let k = 0; k < n; k++) { const t = k / n, px = mix(x, a, t) + (r() - 0.5) * 13, py = mix(y, b, t) + (r() - 0.5) * 13; i || k ? c.lineTo(px, py) : c.moveTo(px, py) } }); c.closePath() }
  // Tears start at the floor and at the edges, where every mountain has some card.
  const tears = [[[-30, 930], [-30, 560], [60, 520], [130, 620], [165, 760], [230, 850], [250, 930]], [[1060, 930], [1060, 400], [990, 350], [940, 480], [925, 640], [870, 740], [850, 850], [770, 890], [760, 930]]], tapes = [[-20, 520, 250, -0.16], [820, 250, 260, 0.2], [830, 690, 240, -0.1]]
  const waves = (c, light, dark) => { const step = 17; for (let x = -step; x < W + step; x += step) { const g = c.createLinearGradient(x, 0, x + step, 0); g.addColorStop(0, dark); g.addColorStop(0.5, light); g.addColorStop(1, dark); c.fillStyle = g; c.fillRect(x, 0, step + 0.5, H) } }
  const colour = canvas(W, H, (c, w, h) => {
    c.fillStyle = '#c4935a'; c.fillRect(0, 0, w, h); const r = random(5)
    for (let x = 0; x < w; x += 17) { c.fillStyle = 'rgba(94,56,20,.13)'; c.fillRect(x, 0, 5, h) }
    for (let i = 0; i < 2600; i++) { c.strokeStyle = r() < 0.5 ? 'rgba(92,52,16,.16)' : 'rgba(255,226,178,.2)'; c.lineWidth = 1 + r(); const x = r() * w, y = r() * h, a = r() * 6.3, l = 5 + r() * 16; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke() }
    tears.forEach((tear, i) => {
      c.save(); jagged(c, tear, 11 + i); c.lineJoin = 'round'; c.strokeStyle = '#f0d9b4'; c.lineWidth = 26; c.stroke(); c.shadowColor = 'rgba(40,18,0,.8)'; c.shadowBlur = 18; c.clip(); waves(c, '#cf9d62', '#6b4217'); jagged(c, tear, 11 + i); c.strokeStyle = 'rgba(44,22,2,.75)'; c.lineWidth = 12; c.stroke(); c.restore()
    })
    for (const [x, y, l, a] of tapes) { c.save(); c.translate(x, y); c.rotate(a); const g = c.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(255,240,196,.88)'); g.addColorStop(0.5, 'rgba(246,221,160,.78)'); g.addColorStop(1, 'rgba(255,240,196,.9)'); c.fillStyle = g; c.shadowColor = 'rgba(50,24,0,.45)'; c.shadowBlur = 9; c.shadowOffsetY = 4; c.beginPath(); c.moveTo(0, 0); c.lineTo(l, 0); for (let k = 0; k <= 8; k++) c.lineTo(l + (k % 2 ? 9 : 0), k * 8); c.lineTo(0, 64); for (let k = 8; k >= 0; k--) c.lineTo(k % 2 ? -9 : 0, k * 8); c.closePath(); c.fill(); c.restore() }
  })
  const bump = canvas(W, H, (c, w, h) => {
    c.fillStyle = '#b8b8b8'; c.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 17) { c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(x, 0, 6, h) }
    tears.forEach((tear, i) => { c.save(); jagged(c, tear, 11 + i); c.clip(); waves(c, '#8a8a8a', '#101010'); c.restore() })
    for (const [x, y, l, a] of tapes) { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = '#dcdcdc'; c.fillRect(0, 0, l, 64); c.restore() }
  })
  return { colour: texture(colour), bump: texture(bump, false) }
}

/** Heads is up, tails is down: that is how the fake line was made. */
export function face() {
  const draw = high => canvas(1024, 512, (c, w, h) => {
    c.fillStyle = high ? '#808080' : '#ffc862'; c.fillRect(0, 0, w, h)
    ;[[256, 'Heads', -1], [768, 'Tails', 1]].forEach(([x, word, down]) => {
      const mark = high ? '#ffffff' : '#6a3300', field = high ? '#4a4a4a' : '#f5ae3c'
      c.fillStyle = field; c.beginPath(); c.arc(x, 256, 204, 0, 7); c.fill(); c.strokeStyle = high ? '#d8d8d8' : '#ffe3a6'; c.lineWidth = 9; c.beginPath(); c.arc(x, 256, 186, 0, 7); c.stroke()
      c.fillStyle = c.strokeStyle = mark; c.lineJoin = 'round'; c.lineWidth = 16; const y = 196
      c.beginPath(); c.moveTo(x, y + down * 86); c.lineTo(x + 84, y + down * 2); c.lineTo(x + 34, y + down * 2); c.lineTo(x + 34, y - down * 66); c.lineTo(x - 34, y - down * 66); c.lineTo(x - 34, y + down * 2); c.lineTo(x - 84, y + down * 2); c.closePath(); c.fill(); c.stroke()
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 84px Outfit, sans-serif'; c.fillText(word, x, 356)
    })
  })
  return { colour: texture(draw(false)), bump: texture(draw(true), false) }
}

/** Long, quiet lines under the paint. */
export const grain = () => texture(canvas(512, 512, (c, w, h) => { const r = random(2); c.fillStyle = '#909090'; c.fillRect(0, 0, w, h); for (let i = 0; i < 240; i++) { c.strokeStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.04 + r() * 0.1})`; c.lineWidth = 1 + r() * 3; const y = r() * h, a = (r() - 0.5) * 14; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(w * 0.3, y + a, w * 0.7, y - a, w, y + a * 0.4); c.stroke() } }), false)
