// The ride: the water is the market. Your strategy is a coaster track above it (ahead) or below it (behind).
// Heights come from `line` in results.json and nothing else: one doubling against the market is always `unit` tall.
// The track is a calm version of that line (each half year with its neighbours); the number on the flag is never smoothed.
import { T, clamp, colours, ease, enamel, metal, mix, model, random, shadows, sign, smooth, spring } from './kit.js'
import { submerge, waterMaterial, waterState } from './water.js'

const unit = 1.6, most = 3.1 * unit + 0.5, base = 1.42, level = base + most, long = 17.6
const back = -2.95, shore = -1.05, front = 1.5, toe = front + 1.0, mine = -0.12, theirs = 0.86 // across the way: land | bank | your track, the market's duck | glass | desk
const gauge = 0.15, dock = -3.6, step = 0.5, stilt = 1 // rails; years of platform before the start; years between sleepers and between posts
const up = new T.Vector3(0, 1, 0), hue = c => new T.Color(c)

// ---- the way through the landscape, seen from above: it bends to and fro and ends towards the visitor
const bends = [[-0.2, 0], [0, 0.06], [0.22, 0.34], [0.52, -0.2], [1, 0.56], [1.2, 0.74]]
const angle = v => { let i = 0; while (i < bends.length - 2 && v > bends[i + 1][0]) i++; const [a, p] = bends[i], [b, q] = bends[i + 1]; return mix(p, q, smooth((v - a) / (b - a))) }
const spots = [[0, 0]]; for (let i = 1; i <= 2400; i++) { const a = angle((i - 0.5) / 2000 - 0.1), [x, z] = spots[i - 1]; spots.push([x + Math.cos(a) * long / 2000, z + Math.sin(a) * long / 2000]) }
const middle = [0, 1].map(k => (spots[200][k] + spots[2200][k]) / 2)
function wayOf(span) {
  const way = t => { const v = clamp(t / span, -0.0999, 1.0999), f = (v + 0.1) * 2000, i = Math.min(2399, Math.floor(f)), a = angle(v); return { x: mix(spots[i][0], spots[i + 1][0], f - i) - middle[0], z: mix(spots[i][1], spots[i + 1][1], f - i) - middle[1], tx: Math.cos(a), tz: Math.sin(a) } }
  way.at = (t, side, y, out = new T.Vector3()) => { const p = way(t); return out.set(p.x - p.tz * side, y, p.z + p.tx * side) }
  way.turn = t => -angle(clamp(t / span, -0.0999, 1.0999))
  way.bend = t => (angle((t + 1.5) / span) - angle((t - 1.5) / span)) / (3 * way.year) // radians for each unit of length: + is to the right
  way.year = long / span
  return way
}

// ---- shapes swept along the way
/** An outline with rounded corners: [side, height, normal side, normal height]. */
function outline(points, radius, steps = 4) {
  const out = [], n = points.length
  for (let i = 0; i < n; i++) {
    const p = points[i], a = points[(i + n - 1) % n], b = points[(i + 1) % n], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]), r = Math.min(p[2] ?? radius, la * 0.49, lb * 0.49)
    const s = [p[0] + (a[0] - p[0]) / la * r, p[1] + (a[1] - p[1]) / la * r], e = [p[0] + (b[0] - p[0]) / lb * r, p[1] + (b[1] - p[1]) / lb * r]
    for (let k = 0; k <= steps; k++) {
      const t = k / steps, q = 1 - t, dx = 2 * q * (p[0] - s[0]) + 2 * t * (e[0] - p[0]), dy = 2 * q * (p[1] - s[1]) + 2 * t * (e[1] - p[1]), d = Math.hypot(dx, dy) || 1
      out.push([q * q * s[0] + 2 * q * t * p[0] + t * t * e[0], q * q * s[1] + 2 * q * t * p[1] + t * t * e[1], dy / d, -dx / d])
    }
  }
  return out
}
const box = (z0, z1, y0, y1, r = 0.08) => outline([[z1, y0], [z1, y1], [z0, y1], [z0, y0]], r)
/** A solid with rounded ends that follows the way from `from` to `to` (years). */
function sweep(way, from, to, shape, { bevel = 0.08, every = 0.2, colour, lanes } = {}) {
  const at = [], normal = [], index = [], tone = [], lane = [], along = [], n = shape.length, rounds = 4, parts = Math.max(2, Math.ceil((to - from) * way.year / every)), r = bevel / way.year, rings = []
  for (let i = 0; i <= rounds; i++) { const a = i / rounds * Math.PI / 2; rings.push([from + r * (1 - Math.cos(a)), bevel * (1 - Math.sin(a)), -Math.cos(a)]) }
  for (let i = 1; i < parts; i++) rings.push([mix(from + r, to - r, i / parts), 0, 0])
  for (let i = rounds; i >= 0; i--) { const a = i / rounds * Math.PI / 2; rings.push([to - r * (1 - Math.cos(a)), bevel * (1 - Math.sin(a)), Math.cos(a)]) }
  for (const [t, inset, lean] of rings) {
    const p = way(t), flat = Math.sqrt(1 - lean * lean)
    for (const [o, h, no, nh] of shape) {
      const side = o - no * inset, y = h - nh * inset, c = colour?.(side, y, lean, no, nh) ?? 1
      at.push(p.x - p.tz * side, y, p.z + p.tx * side); normal.push(p.tx * lean - p.tz * no * flat, nh * flat, p.tz * lean + p.tx * no * flat); tone.push(c.r ?? c, c.g ?? c, c.b ?? c)
      if (lanes) { lane.push(t, side); along.push(p.tx, p.tz) }
    }
  }
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = a + n, c = r * n + (i + 1) % n, d = c + n; index.push(a, b, c, c, b, d) }
  const last = (rings.length - 1) * n
  for (let i = 1; i < n - 1; i++) index.push(0, i, i + 1, last, last + i + 1, last + i)
  const g = new T.BufferGeometry(), set = (name, list, size) => g.setAttribute(name, new T.Float32BufferAttribute(list, size))
  set('position', at, 3); set('normal', normal, 3); if (lanes) { set('lane', lane, 2); set('along', along, 2) } else set('color', tone, 3); g.setIndex(index)
  return g
}
const lathe = (points, sides = 20) => new T.LatheGeometry(points.map(p => new T.Vector2(...p)), sides)
const paint = (g, colour) => { const c = hue(colour), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new T.BufferAttribute(a, 3)); return g }
const tinted = (g, colour) => { const c = hue(colour), a = g.attributes.color; for (let i = 0; i < a.count; i++) a.setXYZ(i, a.getX(i) * c.r, a.getY(i) * c.g, a.getZ(i) * c.b); return g }
const join = list => T.mergeGeometries(list.map(g => { const x = g.index ? g.toNonIndexed() : g; for (const name of Object.keys(x.attributes)) if (!['position', 'normal', 'color'].includes(name)) x.deleteAttribute(name); if (!x.attributes.color) paint(x, '#ffffff'); return x }))
const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1, detail = 18) => new T.SphereGeometry(r, detail, Math.ceil(detail * 0.7)).scale(sx, sy, sz).translate(x, y, z)

/** Rings of a rounded-square outline, from the outside to the inside of a hull. rows: [height, half width, half length, colour] */
function hull(rows, rise) {
  const n = 56, at = [], tone = [], index = []
  for (const [y, a, b, c] of rows) for (let i = 0; i < n; i++) {
    const w = i / n * Math.PI * 2, s = Math.sin(w), k = Math.cos(w), p = 2 / 2.9, x = Math.sign(s) * Math.abs(s) ** p * a, z = Math.sign(k) * Math.abs(k) ** p * b
    at.push(x, y + rise(z) * clamp((y - 0.12) / 0.2), z); tone.push(...hue(c).toArray())
  }
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = a + n, c = r * n + (i + 1) % n, d = c + n; index.push(a, c, b, c, d, b) }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('color', new T.Float32BufferAttribute(tone, 3)); g.setIndex(index); g.computeVertexNormals(); return g
}
/** A round bar along the same outline. */
function hoop(y, a, b, r, rise) {
  const points = Array.from({ length: 48 }, (_, i) => { const w = i / 48 * Math.PI * 2, s = Math.sin(w), k = Math.cos(w), p = 2 / 2.9, z = Math.sign(k) * Math.abs(k) ** p * b; return new T.Vector3(Math.sign(s) * Math.abs(s) ** p * a, y + rise(z) * clamp((y - 0.12) / 0.2), z) })
  return new T.TubeGeometry(new T.CatmullRomCurve3(points, true), 72, r, 8, true)
}

/** three.js darkens the edge of small lacquered things. This takes away only as much light as the lacquer reflects. */
const lacquer = s => { s.fragmentShader = s.fragmentShader.replace('F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc )', 'EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness )') }
const font = (px, weight = 600) => `${weight} ${px}px Outfit, sans-serif`
const fit = (c, text, px, room) => { do c.font = font(px); while (c.measureText(text).width > room && (px -= 2) > 12) }

export async function ride({ results, on }) {
  const kit = await model('answer'); kit.updateMatrixWorld(true)
  const first = Math.floor(results.from / 100) + 0.5, last = Math.floor(results.through / 100) + (results.through % 100) / 12, span = last - first, open = results.publicSince / 100 - (results.publicSince % 100) / 100 - first
  const way = wayOf(span), group = new T.Group(), tray = new T.Group(), dummy = new T.Object3D(), spot = new T.Vector3(), other = new T.Vector3(), eye0 = new T.Vector3(), next = random(63), sea = waterState()
  const cream = enamel('#fffdf8', { vertexColors: true }), brass = metal(colours.brass, { roughness: 0.22 }), navy = enamel(colours.ink, { roughness: 0.28 }), toy = enamel('#ffffff', { vertexColors: true, roughness: 0.3 })
  const put = (geometry, material, cast = true) => { const m = new T.Mesh(geometry, material); m.castShadow = cast; m.receiveShadow = true; group.add(m); return m }
  const many = (geometry, material, count, cast = true) => { const m = new T.InstancedMesh(geometry, material, count); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; group.add(m); return m }
  const place = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => { dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, rz, 'YXZ'); dummy.scale.set(sx, sy, sz); dummy.updateMatrix(); return dummy.matrix }
  const onWay = (t, side, y, turn = 0, size = 1) => { way.at(t, side, y, spot); return place(spot.x, spot.y, spot.z, 0, way.turn(t) + turn, 0, size) }
  /** Many small signs with one picture. cells: [x, y, w, h] in pixels of that picture. */
  const cards = (w, h, art, cells) => {
    const g = new T.PlaneGeometry(w, h), list = new Float32Array(cells.length * 4), { width, height } = art.texture.image
    cells.forEach(([x, y, cw, ch], i) => list.set([x / width, 1 - (y + ch) / height, cw / width, ch / height], i * 4)); g.setAttribute('cell', new T.InstancedBufferAttribute(list, 4))
    const m = new T.MeshBasicMaterial({ map: art.texture, transparent: true, toneMapped: false }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 cell;').replace('#include <uv_vertex>', 'vMapUv=uv*cell.zw+cell.xy;') }
    const mesh = many(g, m, cells.length, false); mesh.receiveShadow = false; return mesh
  }
  group.add(tray); const sunk = m => { tray.add(m); return m }
  const from = -4.6, to = span + 4.3

  // ---- the tray: feet, skirt, one desk per decade
  const starts = results.decades.map((name, i) => i ? parseInt(name) - first : from), feet = sunk(many(ball(0.2, 0, 0, 0, 1.15, 0.72, 1.15, 16), navy, 18))
  for (let i = 0; i < 18; i++) feet.setMatrixAt(i, onWay(mix(from + 2, to - 2, Math.floor(i / 2) / 8), i % 2 ? toe - 0.35 : back + 0.45, 0.14))
  sunk(put(sweep(way, from + 0.5, to - 0.5, box(back + 0.16, toe - 0.12, 0.2, 0.46)), enamel('#ff5a08', { envMapIntensity: 0.7, vertexColors: true })))
  const desk = outline([[back, 0.42], [toe, 0.42], [toe, 0.66], [front + 0.13, base + 0.03], [back, base + 0.03]], 0.09), low = (side, y) => mix(0.72, 1, smooth((y - 0.4) / 0.4))
  sunk(put(join(starts.map((s, i) => sweep(way, s + (i ? 0.05 : 0), (starts[i + 1] ?? to) - 0.05, desk, { bevel: 0.07, colour: low }))), cream))
  // Where it stands: a soft dark edge on the floor.
  const shade = sweep(way, from - 1, to + 1, [[toe + 0.75, 0.012, 0, 1], [toe - 0.25, 0.012, 0, 1], [back + 0.2, 0.012, 0, 1], [back - 0.8, 0.012, 0, 1]], { bevel: 0.001, every: 0.4 }); {
    const n = shade.attributes.position.count, a = new Float32Array(n * 4), rows = n / 4; for (let i = 0; i < n; i++) a.set([0.012, 0.08, 0.17, i % 4 === 1 || i % 4 === 2 ? 0.62 * smooth(Math.min(Math.floor(i / 4), rows - 1 - Math.floor(i / 4)) / 7 - 0.5) : 0], i * 4)
    shade.setAttribute('color', new T.BufferAttribute(a, 4)); shade.setIndex(Array.from({ length: rows - 1 }, (_, r) => [0, 1, 2].flatMap(i => { const a = r * 4 + i, b = a + 4; return [a, b, a + 1, a + 1, b, b + 1] })).flat())
  }
  const smear = sunk(put(shade, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, side: T.DoubleSide }), false)); smear.receiveShadow = false; smear.renderOrder = -1

  // ---- the land behind the water: quiet meadow until the ideas were public, a promenade after
  const basin = submerge(enamel('#ffffff', { vertexColors: true, roughness: 0.4 }), sea, level)
  const bank = put(sweep(way, from + 0.1, to - 0.1, box(back + 0.08, shore, base - 0.1, level + 0.12, 0.05)), basin)
  sunk(put(sweep(way, from + 0.3, to - 0.3, box(shore - 0.1, front - 0.05, base - 0.1, base + 0.05, 0.02), { every: 0.4 }), basin, false))
  const land = level + 0.3, turf = (t0, t1, colour) => sweep(way, t0, t1, box(back, shore + 0.07, level + 0.07, land, 0.1), { bevel: 0.1, colour: () => hue(colour) })
  put(join([turf(from + 0.02, open - 0.05, '#3a9c6b'), turf(open + 0.05, to - 0.02, '#ffe3b0')]), enamel('#ffffff', { vertexColors: true, roughness: 0.62, clearcoat: 0.2, clearcoatRoughness: 0.4, envMapIntensity: 0.8 }))

  // ---- the water
  const lip = 0.085, block = [[front, base - 0.04, 1, 0], [front, level - 0.4, 1, 0]]
  for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; block.push([front - lip + lip * Math.cos(a), level - lip + lip * Math.sin(a), Math.cos(a), Math.sin(a)]) }
  for (let i = 1; i <= 14; i++) block.push([mix(front - lip, shore - 0.03, i / 14), level, 0, 1])
  block.push([shore - 0.03, base - 0.04, -1, 0])
  const water = waterMaterial({ state: sea, level, shore, front, perYear: way.year, span, mine, posts: stilt, railFrom: dock })
  const tank = put(sweep(way, from + 0.16, to - 0.16, block, { bevel: lip, every: 0.13, lanes: true }), water.material, false); tank.renderOrder = 2; tank.frustumCulled = false; const cave = put(tank.geometry, water.inside, false); cave.receiveShadow = false; cave.frustumCulled = false; cave.visible = false

  // ---- your track: two rails and a spine, sleepers, and posts that are light above the water and dark below it
  const tubes = [[-gauge, 0, 0.044, 8], [gauge, 0, 0.044, 8], [0, -0.115, 0.062, 8]], rounds = 720, lead = -dock, stops = Array.from({ length: rounds + 1 }, (_, i) => mix(dock, span + 0.35, i / rounds)), ways = stops.map(t => ({ ...way(t), bank: 0 })), wide3 = tubes.reduce((a, t) => a + t[3], 0)
  const bankOf = t => clamp(way.bend(t) * 1.7, -0.34, 0.34); ways.forEach((p, i) => { p.bank = bankOf(stops[i]) })
  const trackGeo = new T.BufferGeometry(), spotOf = new Float32Array((rounds + 1) * wide3 * 3), sideOf = new Float32Array(spotOf.length), levels = new Float32Array(rounds + 1)
  { const index = []; let k = 0; for (const [, , , n] of tubes) { for (let r = 0; r < rounds; r++) for (let i = 0; i < n; i++) { const a = r * wide3 + k + i, b = a + wide3, c = r * wide3 + k + (i + 1) % n, d = c + wide3; index.push(a, b, c, c, b, d) } for (let i = 1; i < n - 1; i++) index.push(rounds * wide3 + k, rounds * wide3 + k + i + 1, rounds * wide3 + k + i) ; k += n } trackGeo.setIndex(index) }
  trackGeo.setAttribute('position', new T.BufferAttribute(spotOf, 3)); trackGeo.setAttribute('normal', new T.BufferAttribute(sideOf, 3))
  const rails = put(trackGeo, submerge(enamel('#ff4a0a', { roughness: 0.26, envMapIntensity: 0.75, emissive: '#ff4a00', emissiveIntensity: 0 }), sea, level, { fade: 0.06, light: 0.35 })); rails.frustumCulled = false
  const ties = Math.floor((span + lead) / step) + 1, sleepers = many(join([new T.RoundedBoxGeometry(0.31, 0.04, 0.062, 1, 0.014).translate(0, -0.022, 0)]), submerge(enamel('#ffe9cf', { vertexColors: true }), sea, level, { fade: 0.35, light: 0.4 }), ties, false)
  const piles = Math.floor(span + lead) + 1, posts = many(new T.CylinderGeometry(0.034, 0.034, 1, 10).translate(0, 0.5, 0), submerge(enamel('#ffffff'), sea, level, { split: ['#ffa25e', '#1a4478'] }), piles)
  // The gap between the water and the track, filled in lightly.
  const veils = [1, -1].map(s => {
    const n = 361, g = new T.BufferGeometry(), at = new Float32Array(n * 6), tone = new Float32Array(n * 8), index = []; for (let i = 0; i < n - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3)
    const c = hue(s > 0 ? '#ff7a2c' : '#021c44'); for (let i = 0; i < n; i++) { tone.set([c.r, c.g, c.b, s > 0 ? 0.3 : 0.1], i * 8); tone.set([c.r, c.g, c.b, 0.62], i * 8 + 4) }
    g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setAttribute('color', new T.BufferAttribute(tone, 4)); g.setIndex(index)
    const m = put(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: T.DoubleSide }), false); m.frustumCulled = false; m.receiveShadow = false; m.renderOrder = s > 0 ? 3 : 1
    return { s, n, at, g, m }
  })

  // ---- the ruler at the finish
  const pole = new T.Group(), poleT = span + 3; way.at(poleT, shore + 0.34, 0, pole.position); group.add(pole)
  const mast = new T.Mesh(new T.RoundedBoxGeometry(0.5, 1, 0.14, 3, 0.06).translate(0, 0.5, 0), submerge(enamel('#fffdf8'), sea, level, { fade: 0.3, light: 0.5 })), knob = new T.Mesh(ball(0.17, 0, 0, 0), brass); pole.add(shadows(mast), shadows(knob))
  const scale = [[2, '4×'], [1, '2×'], [0, '1×'], [-1, '½×'], [-2, '¼×'], [-3, '⅛×']], scaleArt = sign(384, 768, c => scale.forEach(([v, text], i) => { c.fillStyle = v ? colours.ink : '#c94700'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = font(150); c.fillText(text, i % 2 * 192 + 96, Math.floor(i / 2) * 160 + 86) })); scaleArt.paint()
  const marks = cards(0.48, 0.4, scaleArt, scale.map((_, i) => [i % 2 * 192, Math.floor(i / 2) * 160, 192, 160])), notches = many(new T.RoundedBoxGeometry(0.58, 0.05, 0.2, 2, 0.02), navy, scale.length, false); pole.add(marks, notches); marks.renderOrder = 1

  // ---- the decades: they lean back like a desk, or stand up and turn towards a visitor who looks along the way. They flip when you change the strategy.
  const signText = value => (value >= 0.05 ? '+' : '') + (Math.abs(value) < 0.05 ? 0 : value).toFixed(1).replace('-', '−'), warm = value => value > -0.05 ? '#ff9a4d' : '#a9d3f5'
  const row = (c, w, h, name, value, small, large) => { const text = signText(value); c.textAlign = 'right'; c.fillStyle = warm(value); fit(c, text, name.length > 5 ? large * 0.84 : large, w * 0.52); c.fillText(text, w - 20, h * 0.55); const room = w - 52 - c.measureText(text).width; c.textAlign = 'left'; c.fillStyle = '#fff'; fit(c, name, small, room); c.fillText(name, 20, h * 0.54) }
  const boards = [
    { w: 1.7, h: 0.86, cell: [435, 220], draw(c, w, h, name, value) { row(c, w, h, name, value, 88, 154) } },
{ w: 1.9, h: 0.72, cell: [450, 170], draw(c, w, h, name, value) { row(c, w, h, name, value, 88, 136) } }
  ].map(b => {
    const [cw, ch] = b.cell, art = sign(cw * 2, ch * 4, c => plates.forEach((p, i) => { c.save(); c.translate(i % 2 * cw, Math.floor(i / 2) * ch); c.textBaseline = 'middle'; b.draw(c, cw, ch, p.name, p.value ?? 0); c.restore() }))
    return { ...b, art, rim: sunk(many(new T.RoundedBoxGeometry(b.w + 0.11, b.h + 0.11, 0.1, 3, 0.048), brass, 7)), flap: sunk(many(new T.RoundedBoxGeometry(b.w, b.h, 0.13, 4, 0.06), navy, 7)), text: sunk(cards(b.w, b.h, art, results.decades.map((_, i) => [i % 2 * cw, Math.floor(i / 2) * ch, cw, ch]))) }
  })
  const plates = results.decades.map((name, i) => {
    const a = i ? starts[i] : from + 0.1, b = starts[i + 1] ?? to - 1.2, t = (a + b) / 2, slope = Math.atan2(toe - front - 0.13, base + 0.03 - 0.66), p = way(t), centre = way.at(t, (toe + front + 0.13) / 2, (base + 0.69) / 2)
    const bulge = Math.max(0, ...[-1, 1].map(d => { const e = way.at(t + d * 0.9 / way.year, (toe + front + 0.13) / 2, 0); return (e.x - centre.x) * -p.tz + (e.z - centre.z) * p.tx })), n = new T.Vector3(-p.tz * Math.cos(slope), Math.sin(slope), p.tx * Math.cos(slope))
    centre.addScaledVector(n, 0.035 + bulge * Math.cos(slope))
    return { name, t, turn: way.turn(t), slope, centre, stand: way.at(t, toe - 0.1, 1.5), value: null, goal: null, spin: 1 }
  })
  let platesDirty = true

  // ---- signs that pop up beside you during the ride
  const years = []; for (let y = 1980; y <= last; y += 20) years.push(y)
  const yearArt = sign(768, 384, c => years.forEach((y, i) => { c.fillStyle = colours.ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = font(100); c.fillText(y, i % 3 * 256 + 128, Math.floor(i / 3) * 128 + 70) })); yearArt.paint()
  const yearBoards = many(join([paint(new T.CylinderGeometry(0.025, 0.025, 0.55, 10).translate(0, 0.27, 0), '#d99a35'), paint(new T.RoundedBoxGeometry(0.86, 0.44, 0.09, 3, 0.044).translate(0, 0.68, 0), '#fffdf8')]), toy, years.length), yearText = cards(0.84, 0.42, yearArt, years.map((_, i) => [i % 3 * 256, Math.floor(i / 3) * 128, 256, 128])); let popped = -1

  // ---- lamps along the water, lit at night
  const bulbs = Array.from({ length: 13 }, (_, i) => mix(1.2, span - 1.2, i / 12)).filter(t => years.every(y => Math.abs(y - first - t) > 1.2) && Math.abs(t - open) > 1.6), lamp = new T.MeshStandardMaterial({ color: '#fff6e2', emissive: '#ffc070', emissiveIntensity: 0, roughness: 0.25 })
  const globes = many(ball(0.085, 0, 0.48, 0, 1, 1, 1, 14), lamp, bulbs.length), sticks = many(lathe([[0.05, 0], [0.018, 0.05], [0.018, 0.38], [0.055, 0.41], [0, 0.43]].reverse(), 10), brass, bulbs.length, false)
  bulbs.forEach((t, i) => { const m = onWay(t, shore - 0.1, land - 0.02); sticks.setMatrixAt(i, m); globes.setMatrixAt(i, m) })

  // ---- the gate of 1994. It stands askew, so that the sign can be read from the front and by those who ride through.
  const skew = 0.8, gate = new T.Group(), gz = side => side / Math.cos(skew); way.at(open, 0, 0, gate.position); group.add(gate)
  const feetAt = [front - 0.2, shore - 0.3], legs = feetAt.map((side, i) => {
    const leg = new T.Mesh(new T.CylinderGeometry(0.075, 0.075, 1, 20).translate(0, 0.5, 0), submerge(enamel('#fffdf8'), sea, level)), ring = new T.Mesh(lathe([[0, 0.13], [0.09, 0.13], [0.15, 0.06], [0.15, 0], [0, 0]]), brass)
    leg.position.z = ring.position.z = gz(side); gate.add(shadows(leg), shadows(ring, false)); return { leg, ring, high: i }
  })
  const beam = gz(feetAt[0] - feetAt[1]) + 0.5, centre = gz((feetAt[0] + feetAt[1]) / 2), board = new T.Group(); gate.add(board); board.position.z = centre
  const frame3 = new T.RoundedBoxGeometry(0.26, 0.86, beam, 4, 0.12), panel = new T.RoundedBoxGeometry(0.31, 0.66, beam - 0.22, 4, 0.1); board.add(shadows(new T.Mesh(frame3, enamel('#fffdf8'))), new T.Mesh(new T.RoundedBoxGeometry(0.29, 0.73, beam - 0.15, 4, 0.12), brass), new T.Mesh(panel, navy))
  const newsArt = sign(1024, 224, (c, w, h) => { c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffb06e'; c.font = font(100); c.fillText(Math.floor(results.publicSince / 100), w / 2, h * 0.29); c.fillStyle = '#fff'; fit(c, 'the secret is out', 112, w - 30); c.fillText('the secret is out', w / 2, h * 0.74) }); newsArt.paint()
  const news = new T.Mesh(T.mergeGeometries([1, -1].map(s => new T.PlaneGeometry(2.9, 0.634).rotateY(s * Math.PI / 2).translate(s * 0.158, 0, 0))), new T.MeshBasicMaterial({ map: newsArt.texture, transparent: true, toneMapped: false })); board.add(news)
  water.uniforms.dips.value[1].set(poleT, shore + 0.34, 0.27)

  // ---- the toy people of the towers: this turns their small file back into plain numbers
  const piece = name => {
    const node = kit.getObjectByName(name), list = node.isMesh ? [node] : node.children
    return join(list.map(m => {
      const g = new T.BufferGeometry(), a = m.geometry.attributes, v = new T.Vector3(), n = a.position.count, p = new Float32Array(n * 3), d = new Float32Array(n * 3), c = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) { v.fromBufferAttribute(a.position, i).applyMatrix4(m.matrixWorld).toArray(p, i * 3); v.fromBufferAttribute(a.normal, i).normalize().toArray(d, i * 3); v.fromBufferAttribute(a.color, i); c.set([v.x * v.x, v.y * v.y, v.z * v.z], i * 3) }
      g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(d, 3)); g.setAttribute('color', new T.BufferAttribute(c, 3)); g.setIndex(m.geometry.index); return g
    }))
  }

  // ---- trees, people
  const trunk = () => paint(new T.CylinderGeometry(0.035, 0.055, 0.3, 10).translate(0, 0.15, 0), '#c98a4b'), soft = (g, y0, y1) => { const p = g.attributes.position, a = g.attributes.color; for (let i = 0; i < p.count; i++) { const k = mix(0.62, 1.12, smooth((p.getY(i) - y0) / (y1 - y0))); a.setXYZ(i, a.getX(i) * k, a.getY(i) * k, a.getZ(i) * k) } return g }
  const roundTree = join([trunk(), soft(paint(ball(0.29, 0, 0.52, 0, 1, 1.06, 1), '#ffffff'), 0.2, 0.75)])
  const tallTree = join([trunk(), ...[[0.27, 0.16, 0.34], [0.215, 0.36, 0.32], [0.15, 0.56, 0.34]].map(([r, y, h]) => soft(paint(lathe([[0, y], [r * 0.86, y + 0.005], [r, y + 0.05], [r * 0.93, y + 0.1], [0.05, y + h - 0.03], [0, y + h]], 16), '#ffffff'), y, y + h * 0.8))])
  const greens = ['#2f9e6e', '#43b581', '#23845a', '#7ccfa4'].map(hue), kinds = [[], []], leaf = enamel('#ffffff', { vertexColors: true, roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.25 })
  for (let t = from + 1; t < open - 1.6; t += 0.75 + next() * 0.75) { const depth = next(); if (years.some(y => Math.abs(y - first - t) < 1.7) && depth < 0.5) continue; kinds[next() < 0.55 ? 0 : 1].push([t, mix(shore - 0.5, back + 0.4, depth), 0.85 + next() * 0.65, next()]) }
  kinds.forEach((list, k) => { const m = many(k ? tallTree : roundTree, leaf, list.length); list.forEach(([t, side, s, c], i) => { m.setMatrixAt(i, onWay(t, side, land - 0.02, c * 6, s)); m.setColorAt(i, greens[Math.floor(c * 4)]) }) })
  const crowd = [], shirtsOf = ['#ffbe2e', '#2f9e6e', '#7c8cf8', '#ff5a08'], hats = ['#ffffff', '#ff5a08', '#ffbe2e', '#7c8cf8']
  for (let t = open + 1.9; t < span + 2.2; t += 1.2) { const row = t < span - 7.5 ? crowd.length % 3 : 2; if (years.some(y => Math.abs(y - first - t) < 1.5) && row === 0) continue; crowd.push({ t: t + next() * 0.4, side: shore - [0.42, 1.0, 1.5][row] - next() * 0.12, size: 0.78 + next() * 0.16, c: Math.floor(next() * 4), turn: (next() - 0.5) * 0.9, hop: 0 }) }
  const bodies = many(piece('Shirt'), toy, crowd.length), heads = many(join([piece('Face'), piece('Smile')]), toy, crowd.length, false), caps = many(piece('Hat').translate(0, 0.645, 0), toy, crowd.length), armShape = piece('Arm'), arms = many(armShape, toy, crowd.length * 2, false)
  let facing = 0; const armAt = new T.Matrix4(), body = new T.Matrix4()
  const stand = (c, i, y, cheer = 0) => {
    body.copy(onWay(c.t, c.side, land - 0.01 + y, c.turn + facing, c.size)); for (const m of [bodies, heads, caps]) m.setMatrixAt(i, body)
    for (const q of [0, 1]) arms.setMatrixAt(i * 2 + q, armAt.multiplyMatrices(body, place((q ? 1 : -1) * 0.165, 0.28, 0, mix(0.1, -2.7, cheer), 0, (q ? 1 : -1) * mix(0.12, 0.4, cheer))))
  }
  crowd.forEach((c, i) => { stand(c, i, 0); const s = hue(shirtsOf[c.c]); bodies.setColorAt(i, s); arms.setColorAt(i * 2, s); arms.setColorAt(i * 2 + 1, s); caps.setColorAt(i, hue(hats[(c.c + 1 + i) % 4])) })

  // ---- the car: nose at +z. `now` is its front axle.
  const car = new T.Group(), axle = 0.3, rise = z => 0.17 * smooth((-z - 0.16) / 0.3) + 0.035 * smooth((z - 0.2) / 0.3), white = '#ffffff', inside = '#23486f'; group.add(car)
  const shell = join([
    hull([[0.05, 0, 0, '#c9d3dc'], [0.05, 0.17, 0.36, '#c9d3dc'], [0.075, 0.23, 0.435, '#e6ebef'], [0.13, 0.272, 0.485, white], [0.21, 0.293, 0.505, white], [0.3, 0.292, 0.503, white], [0.36, 0.28, 0.49, white], [0.385, 0.262, 0.472, white], [0.37, 0.246, 0.455, white], [0.36, 0.243, 0.45, inside], [0.2, 0.225, 0.43, inside], [0.19, 0, 0, inside]], rise),
    paint(new T.RoundedBoxGeometry(0.4, 0.1, 0.24, 3, 0.045).translate(0, 0.24, -0.12), '#ff5a08'), paint(ball(0.052, 0, 0.235, 0.5, 1, 1, 0.6, 16), '#fff3d2')
  ]), trim = join([hoop(0.388, 0.262, 0.472, 0.02, rise), hoop(0.165, 0.288, 0.5, 0.017, rise), new T.TorusGeometry(0.062, 0.018, 10, 24).translate(0, 0.235, 0.502), new T.CylinderGeometry(0.014, 0.014, 0.95, 10).translate(0, 0.86, -0.42), ball(0.03, 0, 1.345, -0.42, 1, 1, 1, 12),
    new T.TubeGeometry(new T.CatmullRomCurve3([[-0.24, 0.36, 0.1], [-0.235, 0.47, 0.13], [-0.17, 0.5, 0.14], [0, 0.505, 0.145], [0.17, 0.5, 0.14], [0.235, 0.47, 0.13], [0.24, 0.36, 0.1]].map(p => new T.Vector3(...p))), 30, 0.016, 8)])
  const hold = m => { m.castShadow = m.receiveShadow = true; return m }
  car.add(hold(new T.Mesh(shell, enamel('#ffffff', { vertexColors: true, roughness: 0.2 }))), hold(new T.Mesh(trim, metal('#ffc766', { roughness: 0.18 }))))
  const rider = new T.Group(); rider.position.set(0, 0.2, -0.09); rider.scale.setScalar(0.66); car.add(rider)
  const head = new T.Group(), torso = hold(new T.Mesh(tinted(piece('Shirt'), '#ff5a08'), toy)), hat = () => tinted(piece('Hat'), '#ff5a08').translate(0, 0.645, 0), glad = hold(new T.Mesh(join([piece('Face'), piece('Smile'), hat()]), toy)), thrilled = hold(new T.Mesh(join([piece('Face'), piece('Shout'), hat()]), toy)), limb = tinted(armShape.clone(), '#ff5a08'), hands = [-1, 1].map(() => hold(new T.Mesh(limb, toy)))
  head.add(glad, thrilled); rider.add(torso, head, ...hands)
  const bogies = many(join([paint(new T.RoundedBoxGeometry(0.3, 0.07, 0.17, 2, 0.03).translate(0, 0.085, 0), '#e9b44c'), ...[-1, 1].flatMap(s => [-1, 1].map(z => paint(new T.CylinderGeometry(0.05, 0.05, 0.05, 16).rotateZ(Math.PI / 2).translate(s * gauge, 0.08, z * 0.075), colours.ink)))]), toy, 2)

  // ---- flags: how much you have, and who swims beside you
  const cloth = (w, h) => { const g = new T.PlaneGeometry(w, h, 14, 1).translate(-w / 2, 0, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) / w * 5) * 0.035 * Math.min(1, -p.getX(i) * 4)); g.computeVertexNormals(); return g }
  const banner = (w, h, draw) => { const art = sign(Math.round(w * 340), Math.round(h * 340), draw), m = put(cloth(w, h), new T.MeshStandardMaterial({ map: art.texture, roughness: 0.6, side: T.DoubleSide, envMapIntensity: 0.55, emissive: '#ffffff', emissiveMap: art.texture, emissiveIntensity: 0.28 })); return { ...art, m } }
  const flag = banner(0.86, 0.46, (c, w, h, text = '1.0×', side = 'even') => { c.fillStyle = side === 'ahead' ? '#d14a00' : side === 'behind' ? '#fffaf0' : '#33475f'; c.fillRect(0, 0, w, h); c.fillStyle = side === 'behind' ? '#10406c' : '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; fit(c, text, 134, w - 24); c.fillText(text, w / 2, h * 0.54) })
  const theirFlag = banner(0.74, 0.27, (c, w, h) => { c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); c.fillStyle = colours.ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = font(68); c.fillText('Market', w / 2, h * 0.54) }); theirFlag.paint(); flag.paint()

  // ---- the market: a duck on the water
  const duck = new T.Group(), duckHead = new T.Group(), feathers = enamel('#ffffff', { vertexColors: true, roughness: 0.22 }); group.add(duck); {
    const b = new T.SphereGeometry(0.3, 28, 20), p = b.attributes.position
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), tail = smooth((-z - 0.08) / 0.24); p.setXYZ(i, x * (1 - tail * 0.45), y * (y < 0 ? 0.62 : 0.72) * (1 - tail * 0.3) + tail * tail * 0.17, z * 1.18) } b.computeVertexNormals()
    const yellow = '#ffc21a', wing = s => paint(ball(0.15, s * 0.245, 0.03, -0.05, 0.42, 0.72, 1.15).rotateX(-0.12), '#ffb300')
    duck.add(hold(new T.Mesh(join([paint(b, yellow), wing(1), wing(-1), paint(new T.CylinderGeometry(0.013, 0.013, 0.78, 8).translate(0, 0.5, -0.16), '#d99a35')]), feathers)))
    duckHead.add(hold(new T.Mesh(join([paint(ball(0.19, 0, 0.34, 0.17), yellow), paint(ball(0.085, 0, 0.315, 0.36, 1.25, 0.42, 1), '#ff6a13'), ...[-1, 1].flatMap(s => [paint(ball(0.03, s * 0.105, 0.395, 0.318, 1, 1.2, 0.7, 10), colours.ink), paint(ball(0.01, s * 0.1, 0.41, 0.342, 1, 1, 1, 6), '#ffffff')])]).translate(0, 0, -0.17), feathers))); duckHead.position.z = 0.17; duck.add(duckHead)
  }

  // ---- state
  const points = 128; let old = [0], line = [0], raw = [], wave = 1, count = points
  const calm = list => { let a = list; for (let k = 0; k < 3; k++) a = a.map((v, i) => i && i < a.length - 1 ? (a[i - 1] + 2 * v + a[i + 1]) / 4 : v); return a }
  const timeOf = i => i >= count - 1 ? span : i / 2, spread = 0.72
  /** The calmest curve that goes exactly through every published point (a cubic spline). */
  const curve = list => {
    const n = list.length; if (n < 3) return { list, slope: list.map(() => 0) }
    const h = i => timeOf(i + 1) - timeOf(i), d = i => (list[i + 1] - list[i]) / h(i), c = [0], r = [d(0)], m = Array(n).fill(0)
    for (let i = 1; i < n; i++) { const a = i < n - 1 ? h(i) : 1, b = i < n - 1 ? 2 * (h(i - 1) + h(i)) : 2, e = i < n - 1 ? h(i - 1) : 0, rhs = i < n - 1 ? 3 * (h(i) * d(i - 1) + h(i - 1) * d(i)) : 2 * d(n - 2), k = b - a * c[i - 1]; c[i] = e / k; r[i] = (rhs - a * r[i - 1]) / k }
    m[n - 1] = r[n - 1]; for (let i = n - 2; i >= 0; i--) m[i] = r[i] - c[i] * m[i + 1]
    return { list, slope: m.map((v, i) => { if (!i || i === n - 1) return d(i ? n - 2 : 0); const a = Math.abs(d(i - 1)), b = Math.abs(d(i)); return clamp(v, -3 * Math.max(a, b), 3 * Math.max(a, b)) }) }
  }
  const value = ({ list, slope }, t) => {
    const n = list.length; if (t <= 0 || n < 3) return list[0]; if (t >= span) return list[n - 1]
    const end = (n - 2) / 2, i = t >= end ? n - 2 : Math.floor(t * 2), a = timeOf(i), w = timeOf(i + 1) - a, f = clamp((t - a) / w), f2 = f * f, f3 = f2 * f
    return (2 * f3 - 3 * f2 + 1) * list[i] + (f3 - 2 * f2 + f) * w * slope[i] + (3 * f2 - 2 * f3) * list[i + 1] + (f3 - f2) * w * slope[i + 1]
  }
  let mineNow = curve(line), mineOld = curve(old)
  const height = t => level + unit * (wave >= 1 ? value(mineNow, t) : mix(value(mineOld, t), value(mineNow, t), smooth((wave * (1 + spread) - t / span * spread) / 1)))
  const slopeAt = (t, d = 0.12) => (height(t + d) - height(t - d)) / (2 * d * way.year)
  /** Turns an object along the track: x to the side, y away from the track, z ahead. */
  const X = new T.Vector3(), Y = new T.Vector3(), Z = new T.Vector3(), basis = new T.Matrix4()
  const along = (o, p, slope, bank) => { const l = 1 / Math.hypot(1, slope), sb = Math.sin(bank), cb = Math.cos(bank); Z.set(p.tx * l, slope * l, p.tz * l); Y.set(-p.tx * slope * l, l, -p.tz * slope * l); X.set(-p.tz * cb, 0, p.tx * cb).addScaledVector(Y, -sb).negate(); Y.crossVectors(Z, X); o.quaternion.setFromRotationMatrix(basis.makeBasis(X, Y, Z)) }
  function shapeTrack() {
    for (let r = 0; r <= rounds; r++) levels[r] = height(stops[r])
    const gapT = (stops[2] - stops[0]) * way.year; let k = 0
    for (let r = 0; r <= rounds; r++) {
      const p = ways[r], s = (levels[Math.min(rounds, r + 1)] - levels[Math.max(0, r - 1)]) / (r && r < rounds ? gapT : gapT / 2), l = 1 / Math.hypot(1, s), nx = -p.tx * s * l, nz = -p.tz * s * l, sb = Math.sin(p.bank), cb = Math.cos(p.bank)
      const bx = -p.tz * cb - nx * sb, by = -l * sb, bz = p.tx * cb - nz * sb, ux = nx * cb - p.tz * sb, uy = l * cb, uz = nz * cb + p.tx * sb
      for (const [o, h, radius, n] of tubes) for (let i = 0; i < n; i++) {
        const c = round8[i][0], e = round8[i][1], ax = bx * c + ux * e, ay = by * c + uy * e, az = bz * c + uz * e
        spotOf[k] = p.x - p.tz * mine + bx * o + ax * radius; spotOf[k + 1] = levels[r] + by * o + h + ay * radius; spotOf[k + 2] = p.z + p.tx * mine + bz * o + az * radius; sideOf[k] = ax; sideOf[k + 1] = ay; sideOf[k + 2] = az; k += 3
      }
    }
    trackGeo.attributes.position.needsUpdate = trackGeo.attributes.normal.needsUpdate = true
    for (let i = 0; i < ties; i++) { const t = Math.min(span + 0.2, dock + 0.1 + i * step), y = height(t); way.at(t, mine, y, dummy.position); along(dummy, way(t), slopeAt(t), bankOf(t)); dummy.scale.setScalar(1); dummy.updateMatrix(); sleepers.setMatrixAt(i, dummy.matrix) }
    for (let i = 0; i < piles; i++) {
      const t = Math.ceil(dock) + i * stilt, h = height(t) - 0.13, y0 = base + lift + 0.02; way.at(t, mine, 0, spot)
      posts.setMatrixAt(i, place(spot.x, y0, spot.z, 0, 0, 0, 1, Math.max(0.01, h - y0), 1))
    }
    sleepers.instanceMatrix.needsUpdate = posts.instanceMatrix.needsUpdate = true
    for (const v of veils) { for (let i = 0; i < v.n; i++) { const t = i / (v.n - 1) * span, y = height(t) - 0.12; way.at(t, mine, 0, spot); v.at.set([spot.x, level, spot.z, spot.x, v.s > 0 ? Math.max(level, y) : Math.min(level, y), spot.z], i * 6) } v.g.attributes.position.needsUpdate = true }
    for (let i = 0; i < 1024; i++) water.heights[i] = height(i / 1023 * span) - level; water.dirty()
  }
  const round8 = Array.from({ length: 8 }, (_, i) => [Math.cos(i / 8 * Math.PI * 2), Math.sin(i / 8 * Math.PI * 2)])

  /** The pace of the ride: slow over the top, fast down a dive. Also a calm version of the track for the camera. */
  const grid = 640; let pace = [1], calmH = [level], calmS = [0], wholeRide = 1
  function plan() {
    const h = Array.from({ length: grid + 1 }, (_, i) => level + unit * value(mineNow, i / grid * span)), r = Math.round(1.5 / span * grid)
    const blur = a => a.map((_, i) => { let s = 0, w = 0; for (let k = -2 * r; k <= 2 * r; k++) { const g = Math.exp(-k * k / (r * r)); s += a[clamp(i + k, 0, grid)] * g; w += g } return s / w })
    calmH = blur(h); calmS = calmH.map((_, i) => (calmH[Math.min(grid, i + 1)] - calmH[Math.max(0, i - 1)]) / (2 * span / grid * way.year))
    let v = 0.7; pace = calmS.map((s, i) => { v = ease(v, clamp(Math.exp(-2.1 * s), 0.45, 2.3), 2.2, span / grid); return v * smooth(0.35 + i / 14) * mix(0.5, 1, smooth((grid - i) / 16)) }); wholeRide = pace.reduce((a, v) => a + 1 / v, 0) / grid * span
  }
  const read = (list, t) => { const f = clamp(t / span) * (list.length - 1), i = Math.min(list.length - 2, Math.floor(f)); return list.length < 2 ? list[0] : mix(list[i], list[i + 1], f - i) }

  const depthOf = () => clamp(-Math.min(...line) * unit + 0.55, 1.45, most), topOf = () => { const high = Math.max(...line); return high > 0.15 ? Math.max(1.22, high + 0.22) : 0.36 }, gateOf = () => level + Math.max(1.0, unit * value(mineNow, open) + 0.95, unit * value(mineNow, open + 2) + 0.95) + 0.72
  let gateNow = 0, time = span, goal = span, speed = 0, playing = false, held = false, idle = 9, near = 0, above = 0, cheer = 0, intro = 'wait', wide = false, dirty = true, fitted = '', home = null, aimed = null, lift = null, top = 1
  let duckSpin = 0, wake = 0, body2 = [0, 0], turnHead = 0, thrill = 0, lean = 0, plateYaw = 9, crestNow = 0, raised = 0, gateMoved = true, rateNow = 1, tag = ''
  const view = { look: [0, 4, 0], tall: 9, wide: 22, yaw: -0.3, pitch: 0.36, fov: 24, swing: 0.5 }, big = tight => mix(1.62, 1.75, tight)

  /** The whole landscape in the free area, whatever its shape. */
  function frame(w, h) {
    const shape = w / h, tight = smooth((1.5 - shape) / 0.5), yaw = mix(-0.34, 1.02, tight), pitch = mix(0.38, 0.6, tight), fov = mix(26, 44, tight), tan = Math.tan(fov * Math.PI / 360), low = most - depthOf(), k = big(tight)
    const toward = new T.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)), right = new T.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), high = new T.Vector3().crossVectors(toward, right), all = []
    for (let t = from; t <= to + 0.01; t += (to - from) / 24) { const top = Math.max(level + 0.3, level + 0.1 + unit * value(mineNow, t)); for (const [s, y] of [[toe, low + 0.2], [mine, top], [back + 0.4, level + 1.05]]) all.push(way.at(t, s, y)) }
    if (tight > 0.5) for (const p of plates) all.push(p.stand.clone().setY(low + 1.3).addScaledVector(right, -2.15))
    all.push(way.at(open, feetAt[0], gateOf() + 0.4), way.at(open, feetAt[1], gateOf() + 0.4), way.at(poleT, shore + 0.3, level + topOf() * unit + 0.3), way.at(span - 1, mine, level + unit * value(mineNow, span) + 1.42 * k))
    const look = new T.Vector3(0, 3, 0); let wide = 24, tall = 10
    for (let k = 0; k < 14; k++) {
      // The camera's own angle covers the whole window; `reach` is the same distance that world.js will use.
      const reach = api.canvas / (2 * tan * Math.min(h / tall, w / wide)); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9
      for (const p of all) { spot.copy(p).sub(look); const z = reach / (reach - spot.dot(toward)), x = spot.dot(right) * z, y = spot.dot(high) * z; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
      look.addScaledVector(right, (x0 + x1) / 2).addScaledVector(high, (y0 + y1) / 2); wide = (x1 - x0) * 1.01; tall = (y1 - y0) * 1.01
    }
    return { look, wide, tall, yaw, pitch, fov, tight }
  }

  const end = () => { if (intro !== null) { intro = null; wave = 1; dirty = true } } // the opening stops as soon as somebody touches anything

  const api = {
    group, view, canvas: 800,
    get time() { return time }, get playing() { return playing }, get span() { return span },
    /** Another strategy: the track moves to its new heights, from the past to today. */
    set(given, decades, still) {
      if (raw.length === given.length && given.every((v, i) => v === raw[i])) return
      raw = given; const list = calm(given)
      const before = line.length === list.length ? list.map((_, i) => (height(timeOf(i)) - level) / unit) : list.map(() => 0); line = list; count = list.length; old = before; mineOld = curve(old); mineNow = curve(line); plan(); wave = still ? 1 : 0; dirty = true; fitted = ''
      plates.forEach((p, i) => { p.goal = decades[i]; if (still || p.value === null) { p.value = p.goal; p.spin = 1 } else p.spin = -i * 0.09 }); for (const b of boards) b.art.paint(); platesDirty = true
    },
    /** The words on your flag: the same as on the page. */
    label(text, side) { if (text + side !== tag) { tag = text + side; flag.paint(text, side) } },
    go(t) { end(); playing = false; speed = 0; goal = clamp(t, 0, span); idle = 0 },
    grab() { end(); playing = false; held = true; speed = 0; goal = time; idle = 0 },
    pull(years) { goal = clamp(goal + years, 0, span); idle = 0 },
    let_go(v) { held = false; speed = clamp(v, -40, 40); idle = 0 },
    play(yes = true) { end(); playing = yes; speed = 0; if (yes) { if (time > span - 0.4) time = goal = 0; goal = time } idle = 0 },
    /** How many years one pixel is worth where the car is. */
    perPixel: () => (near > 0.5 ? view.tall / 420 : view.wide / 1150) / way.year,
    night(yes) {
      sea.night.value = yes ? 1 : 0; lamp.emissiveIntensity = yes ? 2.6 : 0; rails.material.emissiveIntensity = yes ? 0.16 : 0; smear.material.opacity = yes ? 0.8 : 1
      Object.assign(api.sun, { intensity: yes ? 1.7 : 2.75 }); api.sun.color.set(yes ? '#cfe2ff' : '#fff0d6'); api.sun.shadow.radius = 5; api.rim.intensity = yes ? 1.4 : 1.7; api.scene.environmentIntensity = yes ? 1.05 : 0.62; api.fill.intensity = yes ? 0.1 : 0.06; api.ground.material.opacity = yes ? 0.5 : 0.42
    },
    update(dt, clock, { still, box: area, height: tall, real = dt }) {
      const room = api.stage.getBoundingClientRect(); api.canvas = tall
      const key = `${Math.round(room.width)}x${Math.round(room.height)}x${tall}`
      if (key !== fitted) { const again = fitted === ''; fitted = key; aimed = frame(room.width, room.height); platesDirty = true; if (!home || !again || still) home = aimed }
      if (home !== aimed) { const next = { ...aimed, look: home.look.clone().lerp(aimed.look, 1 - Math.exp(-3 * dt)) }; for (const k of ['wide', 'tall', 'yaw', 'pitch', 'fov', 'tight']) next[k] = ease(home[k], aimed[k], 3, dt); home = Math.abs(next.wide - aimed.wide) + Math.abs(next.tall - aimed.tall) < 0.004 ? aimed : next }
      if (still) { end(); wave = 1; time = goal; speed = 0; near = 0; if (playing) { playing = false; on.stop?.() } }
      // The first time you arrive, the track rises out of the water while car and duck run through all the years.
      if (intro === 'wait') { if (area.top > tall * 0.45 || area.bottom < tall * 0.5) { if (wave) { mineOld = curve(line.map(() => 0)); wave = 0; dirty = true } } else intro = 0 }
      if (typeof intro === 'number') { intro = Math.min(1, intro + real / 3.4); wave = intro; time = goal = span * smooth((intro - 0.1) / 0.9); dirty = true; if (intro >= 1) { intro = null; cheer = 1 } }

      // ---- time
      idle += dt
      const before = time
      if (playing) { rateNow = read(pace, time); time = Math.min(span, time + real * rateNow * wholeRide / 26); goal = time; idle = 0; if (time >= span) { playing = false; idle = 2.6; cheer = 1; on.stop?.() } }
      else { rateNow = ease(rateNow, 1, 3, dt); if (!held && Math.abs(speed) > 0.2) { goal = clamp(goal + speed * dt, 0, span); speed *= Math.exp(-2.6 * dt); idle = 0 } time = Math.abs(goal - time) < 0.002 ? goal : ease(time, goal, 14, dt) }
      const pacing = (time - before) * way.year / Math.max(dt, 0.001)
      on.time?.(playing || intro !== null ? time : goal)

      // ---- the tank is as deep, and the ruler as tall, as this strategy needs
      const deepGoal = most - depthOf(), topGoal = topOf(), gateGoal = gateOf(), quick = lift === null || still
      if (quick || Math.abs(lift - deepGoal) + Math.abs(top - topGoal) + Math.abs(gateNow - gateGoal) > 0.0005) {
        lift = quick ? deepGoal : ease(lift, deepGoal, 4, dt); top = quick ? topGoal : ease(top, topGoal, 4, dt); gateNow = quick ? gateGoal : ease(gateNow, gateGoal, 4, dt); dirty = platesDirty = true
        tray.position.y = api.ground.position.y = lift
        bank.scale.y = (most - lift + 0.06) / (most + 0.06); bank.position.y = level * (1 - bank.scale.y) + 0.12 * (1 - bank.scale.y); water.uniforms.stretch.value = (most - lift - 0.2) / (most - 0.2)
        mast.position.y = base + lift - 0.02; mast.scale.y = level + top * unit - mast.position.y; knob.position.y = level + top * unit + 0.12
        scale.forEach(([v], i) => { const s = v < top - 0.15 && v * unit > lift - most + 0.3 ? 1 : 0; marks.setMatrixAt(i, place(0, level + v * unit + 0.2, 0.074, 0, 0, 0, s || 0.0001)); notches.setMatrixAt(i, place(0, level + v * unit, 0, 0, 0, 0, s || 0.0001)) }); marks.instanceMatrix.needsUpdate = notches.instanceMatrix.needsUpdate = true
        gateMoved = true
      }

      // ---- the track and the decades
      if (wave < 1 && intro === null) { wave = Math.min(1, wave + dt / 1.5); dirty = true }
      if (dirty) { dirty = wave < 1; shapeTrack() }
      let repaint = false; for (const p of plates) if (p.spin < 1) { platesDirty = true; p.spin = still ? 1 : Math.min(1, p.spin + dt / 0.55); if (p.spin >= 0.25 && p.value !== p.goal) { p.value = p.goal; repaint = true } }
      const style = home.tight > 0.5 ? 1 : 0, askew = style ? -skew : skew; if (gate.askew !== askew) { gate.askew = askew; facing = style ? 0.75 : 0; crowd.forEach((c, i) => stand(c, i, 0)); for (const m of [bodies, heads, caps, arms]) m.instanceMatrix.needsUpdate = true; gate.rotation.y = way.turn(open) + askew; water.uniforms.dips.value[0].set(open + gz(feetAt[0]) * Math.sin(askew) / way.year, feetAt[0], 0.075) }
      if (repaint) boards[style].art.paint()
      if (platesDirty || style && view.yaw !== plateYaw) {
        platesDirty = home !== aimed; plateYaw = view.yaw
        boards.forEach((b, k) => { b.rim.visible = b.flap.visible = b.text.visible = k === style && near < 0.4; if (k !== style) return
          plates.forEach((p, i) => {
            if (k) { const y = view.yaw; const far = 1 + 0.3 * (1 - p.t / span); place(p.stand.x - Math.cos(home.yaw) * 0.75 + Math.sin(home.yaw) * 0.35, 1.45, p.stand.z + Math.sin(home.yaw) * 0.75 + Math.cos(home.yaw) * 0.35, -0.35, y, 0, far) } else place(p.centre.x, p.centre.y, p.centre.z, -p.slope, p.turn, 0)
            b.rim.setMatrixAt(i, dummy.matrix); const flip = armAt.makeRotationX(p.spin < 0 ? 0 : smooth(p.spin) * Math.PI * 2); body.multiplyMatrices(dummy.matrix, flip); b.flap.setMatrixAt(i, body); b.text.setMatrixAt(i, body.multiply(armAt.makeTranslation(0, 0, 0.068)))
          }); b.rim.instanceMatrix.needsUpdate = b.flap.instanceMatrix.needsUpdate = b.text.instanceMatrix.needsUpdate = true })
      }

      // ---- the camera: close behind and above the car, or the whole landscape
      const follow = !still && (playing || held || idle < 3.4) ? 1 : 0; near = ease(near, follow, follow ? 2.4 : 1.5, dt); if (Math.abs(near - follow) < 0.0005) near = follow
      if (wide !== near > 0.4) { on.near?.(wide = near > 0.4); platesDirty = true }
      const k = smooth(near), narrow = home.tight, size = mix(big(narrow), 0.8, k), incline = read(calmS, time + 0.6), turn = way.bend(time + 1)
      // The eye is a real place behind and above the car. It ducks under the gate, and dives when the track is deep under water.
      const trail = mix(3.7, 4.3, narrow), eyeT = time - trail / way.year, deep = smooth((level - read(calmH, time + 0.4) - 0.35) / 0.45), under = smooth(1 - Math.abs(eyeT + 0.9 / way.year - open) * way.year / 3)
      way.at(time + 1.3, mix(mine, theirs, mix(mix(0.36, -0.16, narrow), 0.12, deep)), read(calmH, time + 1) + mix(0.42, 0.34, deep) - 0.1 * (1 - deep) * clamp((read(calmH, time + 1) - level) * 0.6), other)
      let crest = 0; for (let i = 0; i <= 10; i++) crest = Math.max(crest, height(mix(eyeT, time, i / 10))); crestNow = ease(crestNow || crest, crest, 5, dt)
      const eyeY = mix(Math.max(level + 0.7, crestNow + 0.95 - under * 0.5, read(calmH, time - 1.5) + 1.62 - incline * 0.5 - under * 0.85), Math.min(level - 0.2, Math.max(crestNow + 0.5, read(calmH, eyeT) + 0.95)), deep)
      way.at(Math.max(from + 1, eyeT), mix(mix(1.55, 0.85, narrow), 0.95, deep), eyeY, eye0); if (eyeT < from + 1) { const p = way(from + 1), d = (from + 1 - eyeT) * way.year; eye0.x -= p.tx * d; eye0.z -= p.tz * d }
      eye0.sub(other); const reachNow = eye0.length(), fovNow = 52 + clamp(rateNow - 1, -0.4, 1) * 10, closeTall = reachNow * 2 * Math.tan(fovNow * Math.PI / 360) * room.height / tall
      view.look = [mix(home.look.x, other.x, k), mix(home.look.y, other.y, k), mix(home.look.z, other.z, k)]
      view.tall = Math.exp(mix(Math.log(home.tall), Math.log(closeTall), k)); view.wide = Math.exp(mix(Math.log(home.wide), Math.log(closeTall * room.width / room.height * 0.99), k))
      view.yaw = mix(home.yaw, Math.atan2(eye0.x, eye0.z), k) + (still ? 0 : Math.sin(clock * 0.35) * 0.02 * (1 - k)); view.pitch = mix(home.pitch, Math.asin(eye0.y / reachNow), k); view.swing = mix(0.4, 0.3 * (1 - deep), k)
      const wet = k > 0.6 && view.look[1] + Math.sin(view.pitch) * reachNow < level - 0.03; if (wet !== cave.visible) { cave.visible = wet; tank.visible = !wet; sea.dive.value = wet ? 1 : 0 }
      api.camera.fov = mix(home.fov, fovNow, k)
      lean = still ? 0 : ease(lean, playing || held ? clamp(turn * 1.15, -0.2, 0.2) : 0, 2.5, dt); api.camera.up.set(Math.cos(view.yaw) * Math.sin(lean), Math.cos(lean), -Math.sin(view.yaw) * Math.sin(lean))

      // ---- the gate lifts its sign for the car, and for the camera behind it
      const lifted = still ? 0 : ease(raised, k * smooth((time - open + 3.2) / 2.4) * smooth((open + 7 - eyeT) / 4) * 2.7, 4, dt); if (Math.abs(lifted - raised) > 0.0004) { raised = lifted; gateMoved = true }
      if (gateMoved) { gateMoved = false; for (const { leg, ring, high } of legs) { ring.position.y = high ? land : base + lift; leg.position.y = ring.position.y; leg.scale.y = gateNow + raised - ring.position.y } board.position.y = gateNow + raised }

      // ---- the car: both axles run on the track, so the front one is exactly at your number
      const y = height(time), wheel = axle * 2 * size / way.year, tail = Math.max(dock + 0.6, time - wheel), yTail = height(tail), here = way(time), pitchNow = (y - yTail) / ((time - tail) * way.year || 1)
      way.at(time, mine, y, spot); way.at(tail, mine, yTail, other)
      let hump = 0; for (let i = 1; i < 8; i++) { const f = i / 8; hump = Math.max(hump, height(mix(tail, time, f)) - mix(yTail, y, f)) }
      along(car, way(time - wheel / 2), clamp(pitchNow, -0.95, 0.95), bankOf(time - wheel / 2)); car.scale.setScalar(size); body2 = still ? [Math.min(hump, 0.3 * size), 0] : spring(...body2, Math.min(hump * 0.8, 0.3 * size), dt, 120, 14)
      car.position.copy(spot).lerp(other, 0.5).addScaledVector(up, 0.08 + 0.02 * size + body2[0])
      for (const [i, t, h] of [[0, time, y], [1, tail, yTail]]) { way.at(t, mine, h, dummy.position); along(dummy, way(t), slopeAt(t), bankOf(t)); dummy.scale.setScalar(1); dummy.updateMatrix(); bogies.setMatrixAt(i, dummy.matrix) } bogies.instanceMatrix.needsUpdate = true

      // ---- its rider: waves at you when you look from afar, throws up both arms when it goes down
      const heading = Math.atan2(here.tx, here.tz), toYou = Math.atan2(Math.sin(view.yaw - heading), Math.cos(view.yaw - heading)), diving = playing && incline < -0.045 ? 1 : 0
      thrill = still ? 0 : ease(thrill, Math.max(diving, smooth(cheer * 1.4)), 6, dt); turnHead = still ? clamp(toYou, -1.1, 1.1) : ease(turnHead, (1 - k) * clamp(toYou, -1.1, 1.1) - k * turn * 1.6, 4, dt); torso.rotation.y = turnHead * 0.35
      head.rotation.set(-0.06 + (1 - k) * -0.05, turnHead, still ? 0 : Math.sin(clock * 1.7) * 0.04); thrilled.visible = thrill > 0.5; glad.visible = !thrilled.visible
      const hello = still ? 0 : (1 - k) * smooth(Math.sin(clock * 0.7) * 3 - 0.6) * (1 - thrill)
      hands.forEach((m, i) => { const s = i ? 1 : -1, l = Math.max(thrill, i ? hello : 0); m.position.set(s * 0.16, 0.27, 0.03); m.rotation.set(mix(-1.05, -2.8, l), 0, s * mix(0.12, 0.7, l) + (l ? Math.sin(clock * (thrill > 0.5 ? 21 : 9)) * 0.18 * l : 0)); m.scale.setScalar(1 + 0.2 * l) })
      const flutter = still ? 0 : Math.sin(clock * 5) * 0.05 + Math.sin(clock * 3.1) * 0.05
      flag.m.position.set(0, 1.12, -0.42).applyMatrix4(car.matrixWorld.compose(car.position, car.quaternion, car.scale)); flag.m.rotation.set(0, view.yaw + flutter, 0); const wide2 = size * mix(1.1, mix(0.95, 0.6, narrow), k); flag.m.scale.setScalar(wide2); const across = 0.86 * wide2 * narrow * smooth((y - level) * 4 + 1) * (1 - k); flag.m.position.x += Math.cos(view.yaw) * across; flag.m.position.z -= Math.sin(view.yaw) * across

      // ---- the duck
      const duckT = time + mix(-0.3 * size, 0.75, k * narrow) / way.year, bob = still ? 0 : Math.sin(clock * 2.1) * 0.016
      way.at(duckT, mix(theirs, 0.46, k * narrow), level + (0.055 + bob) * size, duck.position); duck.scale.setScalar(size * 0.98); duckSpin = ease(duckSpin, clamp(pacing * 0.1, -0.2, 0.2), 3, dt); duck.rotation.set(-duckSpin * 0.6, Math.PI / 2 + way.turn(duckT) + (still ? 0 : Math.sin(clock * 0.9) * 0.08), Math.sin(clock * 1.6) * (still ? 0 : 0.035), 'YXZ')
      duckHead.rotation.y = still ? 0 : ease(duckHead.rotation.y, -2.25 * k + Math.sin(clock * 0.6) * 0.16, 4, dt); theirFlag.m.position.set(0, 0.76, -0.16).applyMatrix4(duck.matrixWorld.compose(duck.position, duck.quaternion.setFromEuler(duck.rotation), duck.scale)); theirFlag.m.rotation.set(0, view.yaw - flutter, 0); theirFlag.m.scale.setScalar(size * 0.9)
      wake = still ? 0 : ease(wake, clamp(Math.abs(pacing) * 0.9), 3, dt); water.uniforms.toy.value.set(duckT, mix(theirs, 0.46, k * narrow), 0.3 * size, wake * (pacing < -0.05 ? 0 : 1))
      const now = y > level; if (now !== above && Math.abs(time - before) > 0.001) water.uniforms.ring.value.set(time, mine, 0); above = now; water.uniforms.ring.value.z = Math.min(1, water.uniforms.ring.value.z + dt / 1.1)

      // ---- people hop when you pass, year signs pop up
      let hopped = false; cheer = value(mineNow, span) > 0 && !still ? Math.max(0, cheer - dt / 2.4) : 0
      crowd.forEach((c, i) => { const to = still ? 0 : Math.max(smooth(cheer * 2), clamp(1 - Math.abs(c.t - time) / 2) * (Math.abs(time - before) > 0.004 ? 1 : 0)); c.hop = still ? 0 : ease(c.hop, to, 6, dt); const h = c.hop > 0.01 ? Math.abs(Math.sin(clock * 8 + i * 1.7)) * 0.16 * c.hop : 0; if (h || c.up) { stand(c, i, h, c.hop); hopped = true } c.up = h })
      if (hopped) for (const m of [bodies, heads, caps, arms]) m.instanceMatrix.needsUpdate = true
      if (popped !== k) { popped = k; years.forEach((y, i) => { const s = Math.max(0.0001, k), m = onWay(y - first, shore - 0.24, land - 0.02, 0, s); dummy.rotation.y = way.turn(y - first) - 0.75; dummy.updateMatrix(); yearBoards.setMatrixAt(i, m); dummy.position.y += 0.68 * s; dummy.translateZ(0.047 * s); dummy.updateMatrix(); yearText.setMatrixAt(i, dummy.matrix) }); yearBoards.visible = yearText.visible = k > 0.01; yearBoards.instanceMatrix.needsUpdate = yearText.instanceMatrix.needsUpdate = true }
      if (!still) sea.tide.value = clock * 0.9
      pole.rotation.y = view.yaw * 0.9

      // ---- the lamp follows, so that shadows stay sharp
      const reach = mix(13, 5, k), sun = api.sun, cell = reach / 1024 * 4, tx = Math.round(view.look[0] / cell) * cell, tz = Math.round(view.look[2] / cell) * cell
      const left = home.yaw - 0.55; sun.position.set(tx + Math.sin(left) * 17.5, level + 13, tz + Math.cos(left) * 17.5); sun.target.position.set(tx, level - 1.5, tz)
      const eye = sun.shadow.camera; if (eye.right !== reach) { Object.assign(eye, { left: -reach, right: reach, top: reach * 0.8, bottom: -reach * 0.8, near: 1, far: 60 }); eye.updateProjectionMatrix() }
    },
    busy: () => wave < 1 || playing
  }
  group.traverse(o => { const m = o.material; if (m?.clearcoat && !m.dipped) { m.dipped = true; const old = m.onBeforeCompile; m.onBeforeCompile = s => { old?.call(m, s); lacquer(s) } } })
  return api
}
