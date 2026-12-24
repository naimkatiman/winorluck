// The way of the long roll, in pixels of the page: x to the right, y down, z towards the visitor. No 3D in here, so it can be tested alone.
import { clamp, mix } from './math.js'

/** The last bowl, in units of the stage: its radius and middle, its opening, the size of its marbles and of the orange one. */
export const bowl = { r: 92, y: 170, open: 0.72, q: 12.2, ball: 18 }
/** How 125 marbles lie in it, as many as in the machine: they fall, push each other aside and come to rest. Always the same way. */
export const heap = (() => {
  const { r, q } = bowl, all = [], room = r - q - 1; let seed = 11
  const next = () => (seed = seed * 16807 % 2147483647) / 2147483647
  for (let i = 0; i < 125; i++) { const a = next() * 2 * Math.PI, d = Math.sqrt(next()) * 60; all.push([Math.cos(a) * d, -60 + i * 1.1, Math.sin(a) * d]) }
  for (let step = 0; step < 260; step++) {
    const fall = step < 200 ? 1.1 : 0.25
    for (const p of all) p[1] -= fall
    for (let i = 0; i < 125; i++) {
      const p = all[i]
      for (let j = 0; j < i; j++) { const o = all[j], x = p[0] - o[0], y = p[1] - o[1], z = p[2] - o[2], l2 = x * x + y * y + z * z; if (l2 < 4 * q * q && l2 > 0) { const l = Math.sqrt(l2), k = (2 * q - l) / l * 0.5; p[0] += x * k; p[1] += y * k; p[2] += z * k; o[0] -= x * k; o[1] -= y * k; o[2] -= z * k } }
      const l = Math.hypot(...p); if (l > room) for (let c = 0; c < 3; c++) p[c] *= room / l
    }
  }
  return all
})()
/** Where the orange one comes to rest: on top, in the middle. */
export const peak = bowl.y + Math.max(...heap.map(([x, y, z]) => { const d2 = (bowl.q + bowl.ball) ** 2 - x * x - z * z; return d2 > 0 ? y + Math.sqrt(d2) : -bowl.r }))

const soft = t => { t = clamp(t); return t * t * (3 - 2 * t) }
export const AIR = 0, RAIL = 1, TUBE = 2

/**
 * width: of the page. R: radius of the marble. left, right: middle of the two margins. narrow: a phone, with one lane on the right.
 * tray: [x, y] where the marble waits. under: where the first rail starts on a phone. gaps: [top, bottom] of the free room before each section; the last one is the end.
 * cup: { x, floor, u } the last stage. kinds: one name per section.
 */
export function course({ width, R, left, right, narrow, tray, under, gaps, cup, plans }) {
  const pts = [], marks = [], parts = [], step = Math.min(4, R * 0.36)
  let x = tray[0], y = tray[1], z = 0
  const put = (a, b, c, kind) => { pts.push([a, b, c, kind]); x = a; y = b; z = c }
  const here = () => pts.length - 1
  const run = (length, kind, at) => { const n = Math.max(2, Math.ceil(length / step)); for (let i = 1; i <= n; i++) put(...at(i / n), kind) }
  put(x, y, z, AIR)

  /** A nearly flat rail to x1, y1, with one toy on its way. */
  function cross(x1, y1, toy, id, spot = 0.5) {
    const x0 = x, y0 = y, z0 = z, dir = Math.sign(x1 - x0), long = Math.abs(x1 - x0), level = q => mix(y0, y1, q), settle = q => z0 * (1 - soft(q * long / (R * 14)))
    const flat = (from, to, a = 0, b = 0) => run((to - from) * long, RAIL, t => { const q = mix(from, to, t); return [mix(x0, x1, q), level(q), settle(q) + mix(a, b, soft(t))] })
    const xm = mix(x0, x1, spot)
    if (toy === 'loop') {
      const r = R * 3.1, off = R * 1.02
      flat(0, spot, 0, off); marks.push({ toy, id, x: xm, y: level(spot), r, dir, i: here() + Math.round(Math.PI * r / step) })
      const yb = level(spot); run(2 * Math.PI * r, RAIL, t => [xm + dir * r * Math.sin(t * 2 * Math.PI), yb - r * (1 - Math.cos(t * 2 * Math.PI)), mix(off, -off, soft(t))])
      flat(spot, 1, -off, 0)
    } else if (toy === 'seesaw') {
      const L = R * (narrow ? 6 : 8), a = spot - L / long, b = spot + L / long
      flat(0, a); const yin = y, pivot = yin - 0.1 * L; marks.push({ toy, id, x: xm, y: pivot, L, dir, i: here() + Math.round(L / step * 1.25), from: here(), to: here() + Math.ceil(2 * L / step) })
      run(2 * L, AIR, t => { const q = t * 2 - 1; return [xm + dir * q * L, pivot - lean(q) * q * L, 0] })
      const from = y; run((1 - b) * long, RAIL, t => [mix(xm + dir * L, x1, t), mix(from, Math.max(y1, from + 4), t), 0])
    } else {
      flat(0, spot); marks.push({ toy, id, x, y, z, dir, i: here() }); flat(spot, 1)
    }
    return dir
  }
  /** A brass spring around a pole. It starts in front, moving `dir`, and leaves at the back in the other direction. */
  function helix(xc, r, y1, dir, half = 0.5) {
    const y0 = y, turns = Math.max(1, Math.round((y1 - y0) / (R * 4.1))) + half
    parts.push({ type: 'pole', x: xc, z: -r, from: y0 - R * 2.6, to: y1 + R * 1.6 })
    run(2 * Math.PI * r * turns, RAIL, t => { const a = t * turns * 2 * Math.PI; return [xc + dir * r * Math.sin(a), mix(y0, y1, t), -r + r * Math.cos(a)] })
  }
  /** Coloured bars, like a xylophone. The marble hops from one to the next. */
  function bars(xc, y1, dir) {
    const a = R * 1.45, y0 = y, n = Math.max(2, 2 * Math.round((y1 - y0) / (R * 4.3) / 2)), P = (y1 - y0) / n
    const at = v => [xc + dir * a * Math.cos(Math.PI * v), y0 + P * (v + 1.1 * Math.sin(2 * Math.PI * v) / (2 * Math.PI) + 0.35 * Math.sin(4 * Math.PI * v) / (4 * Math.PI)), 0]
    const x0 = x; run(a, AIR, t => [mix(x0, xc + dir * a, t), y0, z * (1 - t)])
    for (let i = 0; i < n; i++) {
      const s = here(); run(P * 1.6, AIR, t => at(i + t))
      const [ax, ay] = at(i + 0.4), [bx, by] = at(i + 0.6), [mx, my] = at(i + 0.5)
      parts.push({ type: 'bar', x: mx, y: my, turn: Math.atan2(by - ay, Math.abs(bx - ax)) * Math.sign(bx - ax), n: i, i: Math.round((s + here()) / 2) })
    }
  }
  const bend = (ax, ay, bx, by, cx, cy, kind) => run(Math.abs(bx - ax) + Math.abs(by - ay), kind, t => [(1 - t) ** 2 * ax + 2 * t * (1 - t) * cx + t * t * bx, (1 - t) ** 2 * ay + 2 * t * (1 - t) * cy + t * t * by, z * (1 - t)])
  /** A glass tube straight down. It ends on a rail that leads to the other side. */
  function tube(xc, y1, dir) {
    const r = R * 2.4; bend(x, y, xc, y + r, xc, y, RAIL)
    parts.push({ type: 'tube', x: xc, z: 0, from: y + R * 0.6, to: y1 - r - R * 0.6 })
    const y0 = y; run(y1 - r - y0, TUBE, t => [xc, mix(y0, y1 - r, t), 0]); bend(xc, y1 - r, xc - dir * r, y1, xc, y1, RAIL)
  }
  /** A funnel: round and round, then through the hole. */
  function funnel(xc, id) {
    const y0 = y + R * 0.9, x0 = x, down = R * 2.9, dir = Math.sign(xc - x0) || 1
    parts.push({ type: 'funnel', x: xc, y: y0, z: 0, id }); run(Math.abs(xc - x0) + R, AIR, t => [mix(x0, xc, t), mix(y - R * 0, y0, t * t), R * 1.5 * soft(t)])
    marks.push({ toy: 'funnel', id, x: xc, y: y0, i: here() })
    run(R * 16, AIR, t => { const a = t * 2.6 * 2 * Math.PI, r = R * mix(1.5, 0.05, t ** 1.2); return [xc + dir * r * Math.sin(a), y0 + down * t ** 1.7, r * Math.cos(a)] })
    const y2 = y; run(R * 2.4, AIR, t => [xc, y2 + R * 2.4 * t, 0])
  }

  // The height of the rail in each gap. On a phone the last one starts lower, close to the cup.
  const heights = gaps.map(([top, bottom], k) => narrow && k === gaps.length - 1 ? cup.floor - 392 * cup.u : top + (bottom - top) * (narrow ? 0.4 : 0.44))
  const stops = [[0, null]] // [index, height on the page, part of the screen]
  gaps.forEach(([top, bottom], k) => {
    const room = bottom - top, last = k === gaps.length - 1, y0 = heights[k], { id, toy, lane, spot } = plans[k]
    let dir
    if (!k && narrow) { // on a phone the marble first leaves to the right, under the machine
      const xs = tray[0] + R * 3, h = y; run(R * 5 + Math.abs(under - h) * 1.5, AIR, t => [mix(tray[0], xs, t), mix(h, under, t * t), 0]); stops.push([here(), y, 0.62])
      cross(right - R * 2.4, under + R * 1.6, null, id); tube(right, y0, 1)
    } else if (!k) { const h = y, xs = tray[0] - R * 7; run(Math.max(R * 6, y0 - h), AIR, t => [mix(tray[0], xs, t), mix(h, y0, t * t), 0]) }
    stops.push([here(), y0, 0.74])
    if (last) {
      // ---- the cup
      const { x: cx, floor, u } = cup, r0 = 136 * u, r1 = 84 * u, high = floor - 348 * u, low = floor - 262 * u, zc = 0, turns = 1.5
      dir = cross(cx, high - 10 * u, toy, id, spot)
      // Slides behind the cup on its way in.
      const from = marks.at(-1).i; for (let i = from; i < pts.length; i++) pts[i][2] = -r0 * soft((i - from) / (pts.length - 1 - from) * 1.25)
      const s = here(), y2 = y; run(Math.PI * 2 * turns * (r0 + r1) / 2, RAIL, t => { const a = t * turns * 2 * Math.PI, r = mix(r0, r1, soft(t)); return [cx + dir * r * Math.sin(a), mix(y2, low, t), zc - r * Math.cos(a)] })
      parts.push({ type: 'spiral', from: s, to: here() })
      const [ax, ay, az] = [x, y, z], end = floor - peak * u, up = R * 1.1; run(r1 + low, AIR, t => [mix(ax, cx, Math.min(1, t * 1.6)), t < 0.5 ? ay - up * 4 * (t * 2) * (1 - t * 2) * 0.5 + (t * 2) ** 2 * R : mix(ay + R, end, ((t - 0.5) * 2) ** 2), mix(az, zc, Math.min(1, t * 1.6))])
      return
    }
    const y2 = heights[k + 1]
    if (narrow) { // out to the left, around, and back to the lane, one floor lower
      const r = R * 1.5, far = left + R * 3.4, low = room * 0.62; dir = cross(far, y0 + room * 0.2, toy, id, spot)
      const h = y; run(Math.PI * r, RAIL, t => [far - r * Math.sin(t * Math.PI), mix(h, y0 + low - room * 0.14, soft(t)), -r + r * Math.cos(t * Math.PI)])
      cross(right - R * 2.4, y0 + low, null, id); stops.push([here(), y, 0.36]); tube(right, y2, 1); return
    }
    const xc = k % 2 ? right : left, r = R * 1.42; dir = xc > x ? 1 : -1
    const y1 = y0 + Math.min(room * 0.5, Math.abs(xc - x) * 0.05)
    if (lane === 'helix') { cross(xc, y1, toy, id, spot); stops.push([here(), y, 0.36]); helix(xc, r, y2, dir) }
    if (lane === 'bars') { cross(xc - dir * R * 0.6, y1, toy, id, spot); stops.push([here(), y, 0.36]); bars(xc, y2, dir) }
    if (lane === 'tube') { cross(xc - dir * R * 2.4, y1 - R, toy, id, spot); stops.push([here(), y, 0.36]); tube(xc, y2, dir) }
    if (lane === 'funnel') { cross(xc - dir * R * 2.4, y1 - R * 1.5, null, id, spot); stops.push([here(), y, 0.36]); funnel(xc, id); helix(xc, r, y2, dir) }
  })
  stops.push([here(), null, 1])

  // Round off the corners.
  for (let pass = 0; pass < 3; pass++) for (let c = 0; c < 3; c++) { let before = pts[0][c]; for (let i = 1; i < pts.length - 1; i++) { const now = pts[i][c]; pts[i][c] = (before + 2 * now + pts[i + 1][c]) / 4; before = now } }

  const n = pts.length, along = new Float32Array(n), side = new Float32Array(n * 3), up = new Float32Array(n * 3), way = new Float32Array(n * 3)
  for (let i = 1; i < n; i++) along[i] = along[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2])
  // Directions in the 3D world, where y points up.
  for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], v = [b[0] - a[0], a[1] - b[1], b[2] - a[2]], l = Math.hypot(...v) || 1; way.set(v.map(c => c / l), i * 3) }
  // `side` points across the rails. In a loop it stays as it was, so that the marble keeps to the inside.
  const set = (i, near) => {
    const [tx, ty, tz] = way.subarray(i * 3, i * 3 + 3); let s = [-tz, 0, tx]; const l = Math.hypot(tx, tz)
    if (l > 0.3 || !near) s = s.map(c => c / (l || 1)); else { const d = near[0] * tx + near[1] * ty + near[2] * tz; s = [near[0] - d * tx, near[1] - d * ty, near[2] - d * tz]; const m = Math.hypot(...s) || 1; s = s.map(c => c / m) }
    if (near && s[0] * near[0] + s[1] * near[1] + s[2] * near[2] < 0) s = s.map(c => -c)
    side.set(s, i * 3); up.set([s[1] * tz - s[2] * ty, s[2] * tx - s[0] * tz, s[0] * ty - s[1] * tx], i * 3); return s
  }
  for (let a = 0; a < n;) {
    let b = a; while (b + 1 < n && (pts[b + 1][3] === RAIL) === (pts[a][3] === RAIL)) b++
    let c = a; while (c < b && Math.hypot(way[c * 3], way[c * 3 + 2]) < 0.6) c++
    if (pts[a][3] === RAIL) { let s = set(c); for (let i = c + 1; i <= b; i++) s = set(i, s); s = Array.from(side.subarray(c * 3, c * 3 + 3)); for (let i = c - 1; i >= a; i--) s = set(i, s) }
    else for (let i = a, s; i <= b; i++) s = set(i, Math.hypot(way[i * 3], way[i * 3 + 2]) < 0.3 ? s : undefined)
    a = b + 1
  }
  return { pts, along, side, up, way, marks, parts, stops, total: along[n - 1], n }
}

/** How a see-saw leans when the marble is at q (-1: first end, 1: last end). */
export const lean = q => mix(0.1, -0.16, soft((q + 0.15) / 0.75))

/** Which part of the way belongs to which scroll position. Always forwards, never a jump. Returns a function scroll -> pixels along the way. */
export function schedule({ stops, along }, height, most) {
  const xs = [], ys = []
  stops.forEach(([i, y, share], k) => {
    const last = k === stops.length - 1, scroll = !k ? 0 : last ? most : y - share * height
    xs.push(k ? Math.max(xs[k - 1] + 40, scroll) : 0); ys.push(along[i])
  })
  // The end must stay within reach, whatever the heights are.
  for (let k = xs.length - 1, room = most; k > 0; k--) { xs[k] = Math.min(xs[k], room); room = xs[k] - Math.min(40, xs[k] / (k + 1)) }
  const n = xs.length, d = [], m = []
  for (let k = 0; k < n - 1; k++) d.push((ys[k + 1] - ys[k]) / Math.max(1, xs[k + 1] - xs[k]))
  for (let k = 0; k < n; k++) m.push(k && k < n - 1 ? (d[k - 1] * d[k] <= 0 ? 0 : 2 * d[k - 1] * d[k] / (d[k - 1] + d[k])) : d[Math.min(k, n - 2)])
  return scroll => {
    if (scroll <= 0) return ys[0]; if (scroll >= xs[n - 1]) return ys[n - 1]
    let k = 0; while (k < n - 2 && scroll > xs[k + 1]) k++
    const w = Math.max(1, xs[k + 1] - xs[k]), t = (scroll - xs[k]) / w, t2 = t * t, t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * ys[k] + (t3 - 2 * t2 + t) * w * m[k] + (3 * t2 - 2 * t3) * ys[k + 1] + (t3 - t2) * w * m[k + 1]
  }
}
