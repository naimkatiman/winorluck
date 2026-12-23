// The ride: a clear block of water is the market. Your strategy's track runs above it (ahead) or dives below it (behind).
// Heights come from `line` in results.json and nothing else: one doubling against the market is always `unit` tall.
import { T, clamp, colours, ease, enamel, metal, mix, random, shadows, sign, smooth, spring } from './kit.js'

const unit = 1.2, most = 4.2, base = 1.42, level = base + most, mine = 0.62, theirs = -0.42, front = 1.4, shore = -1.02, back = -3.05
const up = new T.Vector3(0, 1, 0), hue = c => new T.Color(c)

// ---- the way through the landscape: an S seen from above, measured in years
const bend = 3.3, knots = Array.from({ length: 2401 }, (_, i) => { const v = i / 2000 - 0.1; return [(v - 0.5) * 16, -bend * Math.cos(Math.PI * clamp(v)) + 1.1 * Math.sin(2 * Math.PI * clamp(v)) + 2.2 * Math.PI * (v - clamp(v))] })
const run = [0]; for (let i = 1; i < knots.length; i++) run.push(run[i - 1] + Math.hypot(knots[i][0] - knots[i - 1][0], knots[i][1] - knots[i - 1][1]))
function wayOf(span) {
  const from = run[200], long = run[2200] - from, perYear = long / span
  const way = t => {
    const s = from + t * perYear; let a = 0, b = run.length - 1
    while (b - a > 1) { const m = (a + b) >> 1; run[m] <= s ? a = m : b = m }
    const f = (s - run[a]) / (run[b] - run[a]), [x0, z0] = knots[a], [x1, z1] = knots[b], n = Math.hypot(x1 - x0, z1 - z0), before = knots[Math.max(0, a - 12)], after = knots[Math.min(knots.length - 1, b + 12)]
    const dx = after[0] - before[0], dz = after[1] - before[1], d = Math.hypot(dx, dz) || n
    return { x: mix(x0, x1, f), z: mix(z0, z1, f), tx: dx / d, tz: dz / d }
  }
  way.at = (t, side, y, out = new T.Vector3()) => { const p = way(t); return out.set(p.x - p.tz * side, y, p.z + p.tx * side) }
  way.turn = t => { const p = way(t); return Math.atan2(-p.tz, p.tx) }
  way.year = perYear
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
const box = (z0, z1, y0, y1) => [[z1, y0], [z1, y1], [z0, y1], [z0, y0]]
/** A solid with rounded edges that follows the way from `from` to `to` (years). */
function solid(way, from, to, [z0, z1, y0, y1], radius = 0.08, seat) {
  const at = [], normal = [], index = [], colour = [], bevel = 4, long = Math.max(2, Math.ceil((to - from) * way.year / 0.22)), r = radius / way.year, rings = []
  for (let i = 0; i <= bevel; i++) { const a = i / bevel * Math.PI / 2; rings.push([from + r * (1 - Math.cos(a)), radius * (1 - Math.sin(a)), -Math.cos(a)]) }
  for (let i = 1; i < long; i++) rings.push([mix(from + r, to - r, i / long), 0, 0])
  for (let i = bevel; i >= 0; i--) { const a = i / bevel * Math.PI / 2; rings.push([to - r * (1 - Math.cos(a)), radius * (1 - Math.sin(a)), Math.cos(a)]) }
  const count = 20, middle = [(z0 + z1) / 2, (y0 + y1) / 2], hw = (z1 - z0) / 2, hh = (y1 - y0) / 2
  rings.forEach(([t, inset, lean]) => {
    const p = way(t), c = Math.max(0.0001, radius - inset), flat = Math.sqrt(1 - lean * lean)
    for (let q = 0; q < 4; q++) for (let k = 0; k < 5; k++) {
      const a = (q + k / 4) * Math.PI / 2, nx = Math.cos(a), ny = Math.sin(a), sx = q === 0 || q === 3 ? 1 : -1, sy = q < 2 ? 1 : -1
      const side = middle[0] + sx * (hw - radius) + nx * c, y = middle[1] + sy * (hh - radius) + ny * c
      at.push(p.x - p.tz * side, y, p.z + p.tx * side); normal.push(p.tx * lean - p.tz * nx * flat, ny * flat, p.tz * lean + p.tx * nx * flat)
      const shade = seat ? seat(side, y, lean) : 1; shade.isColor ? colour.push(shade.r, shade.g, shade.b) : colour.push(shade, shade, shade)
    }
  })
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < count; i++) { const a = r * count + i, b = a + count, c = r * count + (i + 1) % count, d = c + count; index.push(a, b, c, c, b, d) }
  const last = (rings.length - 1) * count
  for (let i = 1; i < count - 1; i++) index.push(0, i, i + 1, last, last + i + 1, last + i)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3)); g.setAttribute('color', new T.Float32BufferAttribute(colour, 3)); g.setIndex(index)
  return g
}
/** A track whose height can change: rail(heights) moves it. */
function rail(way, span, shape, side, inside, rings) {
  const n = shape.length, at = new Float32Array((rings + 1) * n * 3), normal = new Float32Array(at.length), index = []
  const ways = Array.from({ length: rings + 1 }, (_, i) => way(i / rings * span))
  for (let r = 0; r < rings; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = a + n, c = r * n + (i + 1) % n, d = c + n; index.push(a, b, c, c, b, d) }
  const g = new T.BufferGeometry(), c = new Float32Array(at.length); for (let i = 0; i < c.length; i += 3) { const [o, h] = shape[i / 3 % n], d = smooth((0.21 - Math.abs(o)) / 0.02) * (h > -0.03 ? 1 : 0); for (let k = 0; k < 3; k++) c[i + k] = mix(1, inside[k], d) }
  g.setAttribute('color', new T.BufferAttribute(c, 3)); g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setAttribute('normal', new T.BufferAttribute(normal, 3)); g.setIndex(index)
  const shapeTo = height => {
    let k = 0
    for (let r = 0; r <= rings; r++) {
      const p = ways[r], t = r / rings * span, y = height(t), step = 0.2, slope = (height(Math.min(span, t + step)) - height(Math.max(0, t - step))) / ((Math.min(span, t + step) - Math.max(0, t - step)) * way.year), l = 1 / Math.hypot(1, slope)
      for (const [o, h, no, nh] of shape) {
        at[k] = p.x - p.tz * (side + o); at[k + 1] = y + h; at[k + 2] = p.z + p.tx * (side + o)
        normal[k] = -p.tz * no - slope * p.tx * nh * l; normal[k + 1] = nh * l; normal[k + 2] = p.tx * no - slope * p.tz * nh * l; k += 3
      }
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true
  }
  return { geometry: g, shapeTo }
}
const gutter = outline([[-0.24, -0.05], [0.24, -0.05], [0.24, 0.06, 0.012], [0.2, 0.06, 0.012], [0.185, 0, 0.02], [-0.185, 0, 0.02], [-0.2, 0.06, 0.012], [-0.24, 0.06, 0.012]], 0.016, 1)
const round = (points, sides = 20) => new T.LatheGeometry(points.map(p => new T.Vector2(...p)), sides)
const paint = (g, colour) => { const c = hue(colour), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new T.BufferAttribute(a, 3)); return g }
const join = list => T.mergeGeometries(list.map(g => { const x = g.index ? g.toNonIndexed() : g; for (const name of Object.keys(x.attributes)) if (!['position', 'normal', 'color'].includes(name)) x.deleteAttribute(name); return x }))

/** three.js darkens the edge of small lacquered things. This takes away only as much light as the lacquer reflects. */
const lacquer = s => { s.fragmentShader = s.fragmentShader.replace('F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc )', 'EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness )') }

export async function ride({ results, on }) {
  const first = Math.floor(results.from / 100) + 0.5, last = Math.floor(results.through / 100) + (results.through % 100) / 12, span = last - first, open = results.publicSince / 100 - (results.publicSince % 100) / 100 - first
  const way = wayOf(span), group = new T.Group(), tray = new T.Group(), signs = [], dummy = new T.Object3D(), spot = new T.Vector3(), other = new T.Vector3(), next = random(63)
  const cream = enamel('#fffdf8', { vertexColors: true }), orange = enamel('#ff5a08', { envMapIntensity: 0.7 }), brass = metal(colours.brass, { roughness: 0.22 }), navy = enamel(colours.ink, { roughness: 0.28 })
  const put = (geometry, material, cast = true) => { const m = new T.Mesh(geometry, material); m.castShadow = cast; m.receiveShadow = true; group.add(m); return m }
  const many = (geometry, material, count, cast = true) => { const m = new T.InstancedMesh(geometry, material, count); m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; group.add(m); return m }
  group.add(tray); const sunk = m => { tray.add(m); return m }
  const from = -1.5, to = span + 2.4

  // ---- the tray: feet, skirt, one block per decade
  const low = (side, y) => 0.8 + 0.2 * smooth((y - 0.4) / 0.5)
  sunk(put(solid(way, from + 0.5, to - 0.5, [back + 0.16, front + 0.1, 0.2, 0.46], 0.08), orange))
  const starts = results.decades.map((name, i) => i ? parseInt(name) - first : from), feet = sunk(many(new T.SphereGeometry(0.2, 16, 10), navy, 18))
  for (let i = 0; i < 18; i++) { way.at(mix(from + 2, to - 2, Math.floor(i / 2) / 8), i % 2 ? front - 0.18 : back + 0.45, 0.14, dummy.position); dummy.scale.set(1.15, 0.72, 1.15); dummy.updateMatrix(); feet.setMatrixAt(i, dummy.matrix) }
  sunk(put(join(starts.map((s, i) => solid(way, s + (i ? 0.04 : 0), (starts[i + 1] ?? to) - 0.04, [back, front + 0.24, 0.44, base], 0.1, low))), cream))

  // ---- the land behind the water: quiet meadow until the ideas were public, a busy promenade after
  const wallTop = hue('#3fb2ee'), wallLow = hue('#0b4c90'), white = hue('#fffdf8'), wall = (side, y, end) => !end && side > shore - 0.09 && y < level + 0.02 ? wallTop.clone().lerp(wallLow, smooth((level - y) / most)) : white
  const glow = { value: 0 }, lit = () => { const m = enamel('#ffffff', { vertexColors: true }); m.onBeforeCompile = s => { lacquer(s); s.uniforms.glow = glow; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float glow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(.03,.34,.62)*max(0.,vColor.b-vColor.r)*glow;') }; return m }, basin = lit()
  const bank = put(solid(way, from + 0.1, to - 0.1, [back + 0.08, shore, base - 0.1, level + 0.1], 0.08, wall), basin)
  const bed = sunk(put(solid(way, from + 0.3, to - 0.3, [shore - 0.1, front - 0.06, base - 0.1, base + 0.015], 0.02, () => wallLow), basin, false))
  const meadow = enamel('#3f9f70', { roughness: 0.62, clearcoat: 0.25, envMapIntensity: 0.7 }), plaza = enamel('#ffd79c', { roughness: 0.5, clearcoat: 0.5 })
  put(solid(way, from + 0.02, open - 0.05, [back, shore + 0.1, level + 0.06, level + 0.3], 0.11), meadow)
  put(solid(way, open + 0.05, to - 0.02, [back, shore + 0.1, level + 0.06, level + 0.3], 0.11), plaza)
  const land = level + 0.3

  // ---- the water
  const sea = solid(way, from + 0.22, to - 0.22, [shore - 0.05, front, base - 0.06, level], 0.045)
  sea.deleteAttribute('color')
  const water = new T.MeshPhysicalMaterial({ color: '#0a6fb8', transparent: true, opacity: 0.6, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.25, depthWrite: false }), tide = { value: 0 }
  // Clear at the top of the glass, deep blue at the bottom.
  water.onBeforeCompile = s => {
    lacquer(s); s.uniforms.tide = tide
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vDeep;varying float vTop;varying vec2 vSpot;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvSpot=position.xz;vDeep=clamp((${level.toFixed(3)}-position.y)/${(level - base).toFixed(3)},0.,1.);vTop=normal.y;`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDeep;varying float vTop;varying vec2 vSpot;uniform float tide;')
      .replace('#include <normal_fragment_maps>', 'vec2 q=vSpot*2.6;vec2 wave=vec2(cos(q.x*1.7+q.y*.6+tide),.6*cos(q.y*2.3-q.x*.8+tide*.8))+.6*vec2(cos(q.x*3.1-q.y*2.2-tide*1.3),cos(q.y*3.7+q.x*1.9+tide*1.1));normal=normalize(normal+mat3(viewMatrix)*vec3(wave.x,0.,wave.y)*.035*smoothstep(.5,1.,vTop));')
      .replace('#include <clearcoat_normal_fragment_maps>', 'clearcoatNormal=normal;')
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat side=1.-smoothstep(.4,.9,vTop);diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.03,.36,.66),vec3(.004,.07,.24),pow(vDeep,.7)),side);diffuseColor.a=mix(.5,mix(.12,.42,vDeep),side);')
  }
  const tank = put(sea, water, false); tank.renderOrder = 2

  // ---- the market's lane: flat, on the water, always
  const lane = rail(way, span, gutter, theirs, [0.62, 0.72, 0.8], 90); lane.shapeTo(() => level + 0.05)
  put(lane.geometry, cream)

  // ---- your track
  const track = rail(way, span, gutter, mine, [0.68, 0.52, 0.42], 420); const strip = put(track.geometry, enamel('#ff4a00', { envMapIntensity: 0.45, roughness: 0.45, clearcoat: 0.5, vertexColors: true, emissive: '#ff4a00', emissiveIntensity: 0 })); strip.frustumCulled = false
  const posts = many(new T.CylinderGeometry(0.036, 0.036, 1, 12).translate(0, 0.5, 0), enamel('#ffffff'), 33), caps = many(round([[0, 0], [0.036, 0], [0.13, 0.09], [0.13, 0.12], [0, 0.12]], 16), brass, 33), shoes = many(round([[0, 0], [0.12, 0], [0.12, 0.03], [0.05, 0.08], [0, 0.08]], 16), brass, 33, false)
  const stands = Array.from({ length: 33 }, (_, i) => mix(0.35, span - 0.35, i / 32))

  // ---- the ruler at the finish
  const words = (w, h, draw) => { const s = sign(w, h, draw); return { ...s, material: new T.MeshBasicMaterial({ map: s.texture, transparent: true, toneMapped: false }) } }
  const labels = [], font = (px, weight = 600) => `${weight} ${px}px Outfit, sans-serif`
  const fit = (c, text, px, most) => { do c.font = font(px); while (c.measureText(text).width > most && (px -= 2) > 12) }
  const pole = new T.Group(); way.at(span + 1.5, shore + 0.22, 0, pole.position); group.add(pole); signs.push(pole)
  const mast = new T.Mesh(new T.RoundedBoxGeometry(0.32, 1, 0.12, 3, 0.05).translate(0, 0.5, 0), enamel('#fffdf8')), knobTop = new T.Mesh(new T.SphereGeometry(0.14, 20, 14), brass)
  pole.add(shadows(mast), shadows(knobTop))
  const marks = [[2, '4×'], [1, '2×'], [0, '1×'], [-1, '½×'], [-2, '¼×'], [-3, '⅛×']].map(([v, text]) => {
    const g = new T.Group(), s = words(192, 112, c => { c.fillStyle = v ? colours.ink : '#d14a00'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = font(98); c.fillText(text, 96, 60) }); s.paint()
    const plate = new T.Mesh(new T.PlaneGeometry(0.36, 0.21), s.material), notch = new T.Mesh(new T.RoundedBoxGeometry(0.38, 0.04, 0.16, 2, 0.015), v ? navy : orange)
    plate.position.set(0, 0.15, 0.064); g.add(plate, notch); g.position.y = level + v * unit; pole.add(g)
    return { v, g }
  })

  // ---- decade plates on the front: they flip when you change the strategy
  const plates = results.decades.map((name, i) => {
    const a = i ? starts[i] : from + 0.1, b = starts[i + 1] ?? to - 0.4, middle = (a + b) / 2, wide = Math.min((b - a) * way.year - 0.5, 2.4), high = 0.66, g = new T.Group()
    const m = way(middle), face0 = way.at(middle, front + 0.24, 0), off = Math.max(0, ...[-1, 1].map(d => { const e = way.at(middle + d * (wide / 2 + 0.06) / way.year, front + 0.24, 0); return (e.x - face0.x) * -m.tz + (e.z - face0.z) * m.tx }))
    way.at(middle, front + 0.24 + off, (0.44 + base) / 2 + 0.01, g.position); g.rotation.y = way.turn(middle); tray.add(g)
    const rim = new T.Mesh(new T.RoundedBoxGeometry(wide + 0.09, high + 0.09, 0.07, 3, 0.034), brass); rim.castShadow = true; g.add(rim)
    const flap = new T.Group(); flap.add(new T.Mesh(new T.RoundedBoxGeometry(wide, high, 0.1, 3, 0.045), navy)); g.add(flap)
    const face = words(Math.round(wide * 256), Math.round(high * 256), (c, w, h, value) => {
      c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = '#fff'; const small = w < 440; c.font = font(small ? 40 : 62); c.fillText(name, small ? 18 : 26, h * 0.38); c.fillStyle = '#b9cfe2'; c.font = font(small ? 23 : 31); c.fillText('points a year', small ? 18 : 26, h * 0.72)
      const up = value >= 0.05, text = (up ? '+' : '') + (Math.abs(value) < 0.05 ? 0 : value).toFixed(1).replace('-', '−')
      c.textAlign = 'right'; c.fillStyle = value > -0.05 ? '#ff8b3d' : '#a9cdea'; c.font = font(small ? 76 : 108); c.fillText(text, w - (small ? 18 : 24), h * 0.54)
    })
    const sheet = new T.Mesh(new T.PlaneGeometry(wide, high), face.material); sheet.position.z = 0.0525; flap.add(sheet); labels.push(sheet)
    return { flap, face, middle, value: null, goal: null, spin: 1 }
  })

  // ---- year signs along the shore
  const years = []; for (let y = 1970; y <= last; y += 10) years.push(y)
  for (const y of years) {
    const g = new T.Group(), t = y - first; way.at(t, shore - 0.2, land, g.position); g.rotation.y = way.turn(t) - 0.35; group.add(g); signs.push(g)
    const s = words(256, 128, c => { c.fillStyle = colours.ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = font(92); c.fillText(y, 128, 68) }); s.paint()
    const stick = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.62, 12).translate(0, 0.31, 0), brass), board = new T.Mesh(new T.RoundedBoxGeometry(0.78, 0.42, 0.09, 4, 0.045), enamel('#fffdf8')), text = new T.Mesh(new T.PlaneGeometry(0.72, 0.36), s.material), rear = text.clone()
    board.position.y = 0.78; text.position.set(0, 0.78, 0.047); rear.position.set(0, 0.78, -0.047); rear.rotation.y = Math.PI
    g.add(shadows(stick), shadows(board), text, rear)
  }

  // ---- lamps along the water, lit at night
  const bulbs = Array.from({ length: 13 }, (_, i) => mix(1.2, span - 1.2, i / 12)).filter(t => years.every(y => Math.abs(y - first - t) > 1.1) && Math.abs(t - open) > 1.6), lamp = new T.MeshStandardMaterial({ color: '#fff6e2', emissive: '#ffc070', emissiveIntensity: 0, roughness: 0.25 })
  const globes = many(new T.SphereGeometry(0.085, 14, 10), lamp, bulbs.length), sticks = many(round([[0.035, 0], [0.018, 0.05], [0.018, 0.4], [0.05, 0.42], [0, 0.43]].reverse(), 10), brass, bulbs.length)
  bulbs.forEach((t, i) => { way.at(t, shore - 0.02, land - 0.02, dummy.position); dummy.scale.setScalar(1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); sticks.setMatrixAt(i, dummy.matrix); dummy.position.y += 0.48; dummy.updateMatrix(); globes.setMatrixAt(i, dummy.matrix) })

  // ---- the gate of 1994
  // It stands askew, so that the sign can be read from the front and by those who ride through.
  const lean = 0.62, gate = new T.Group(), gz = side => side / Math.cos(lean); way.at(open, 0, 0, gate.position); gate.rotation.y = way.turn(open) + lean; group.add(gate)
  const legs = [front + 0.06, shore - 0.4].map((side, i) => {
    const leg = new T.Mesh(new T.CylinderGeometry(0.085, 0.085, 1, 20).translate(0, 0.5, 0), enamel('#fffdf8')), ring = new T.Mesh(round([[0, 0], [0.17, 0], [0.17, 0.06], [0.1, 0.13], [0, 0.13]]), brass)
    leg.position.z = ring.position.z = gz(side); gate.add(shadows(leg), shadows(ring)); return { leg, ring, high: i }
  })
  const beam = gz(front - shore) + 0.42, centre = gz((front + shore - 0.34) / 2), board = new T.Group(); gate.add(board)
  board.add(shadows(new T.Mesh(new T.RoundedBoxGeometry(0.18, 0.72, beam + 0.08, 4, 0.08), brass)), shadows(new T.Mesh(new T.RoundedBoxGeometry(0.24, 0.63, beam, 4, 0.1), navy)))
  board.position.z = centre
  const news = words(1024, 224, (c, w, h) => { c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffd9bd'; c.font = font(76); c.fillText(`Since ${Math.floor(results.publicSince / 100)}`, w / 2, h * 0.26); c.fillStyle = '#fff'; fit(c, 'the ideas are public', 108, w - 60); c.fillText('the ideas are public', w / 2, h * 0.7) }); news.paint()
  for (const s of [1, -1]) { const p = new T.Mesh(new T.PlaneGeometry(2.7, 0.59), news.material); p.position.x = s * 0.123; p.rotation.y = s * Math.PI / 2; board.add(p) }

  // ---- trees, hills, people
  const leaf = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, clearcoat: 0.4, clearcoatRoughness: 0.3 }), trunk = () => paint(new T.CylinderGeometry(0.035, 0.05, 0.3, 10).translate(0, 0.15, 0), '#c98a4b')
  const ballTree = join([trunk(), paint(new T.SphereGeometry(0.27, 14, 10).scale(1, 1.08, 1).translate(0, 0.5, 0), '#ffffff')])
  const tallTree = join([trunk(), paint(round([[0, 0.16], [0.2, 0.17], [0.235, 0.24], [0.2, 0.42], [0.11, 0.74], [0.04, 0.92], [0, 0.95]].reverse().reverse(), 18), '#ffffff')])
  const greens = ['#2f9e6e', '#3fae7c', '#23845a', '#79c99f'].map(hue), kinds = [[], []]
  for (let t = from + 1.2; t < open - 1.3; t += 0.62 + next() * 0.7) { const depth = next(); if (years.some(y => Math.abs(y - first - t) < 1.6) && depth < 0.45) continue; kinds[next() < 0.55 ? 0 : 1].push([t, mix(shore - 0.45, back + 0.35, depth), 0.75 + next() * 0.65, next()]) }
  kinds.forEach((list, k) => { const m = many(k ? tallTree : ballTree, leaf, list.length); list.forEach(([t, side, s, c], i) => { way.at(t, side, land - 0.02, dummy.position); dummy.scale.setScalar(s); dummy.rotation.set(0, c * 6, 0); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, greens[Math.floor(c * 4)]) }) })
  const person = join([paint(round([[0, 0.3], [0.045, 0.29], [0.06, 0.24], [0.085, 0.1], [0.1, 0.02], [0.085, 0], [0, 0]].reverse(), 10), '#ffffff'), paint(new T.SphereGeometry(0.075, 10, 7).translate(0, 0.345, 0), '#ffffff')])
  const crowd = [], shirts = [colours.r, colours.c, colours.p, colours.q, '#fffdf8', '#fffdf8'].map(hue)
  for (let t = open + 0.75; t < to - 0.7; t += 0.36) for (let row = 0; row < 2; row++) { if (next() < 0.22 || years.some(y => Math.abs(y - first - t) < 1.45) && row === 0) continue; crowd.push({ t: t + next() * 0.16, side: shore - 0.3 - row * 0.62 - next() * 0.42, size: 1.12 + next() * 0.35, colour: Math.floor(next() * 6), turn: next() - 0.5, hop: 0 }) }
  const people = many(person, new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12 }), crowd.length)
  const stand = (c, i, y) => { way.at(c.t, c.side, land - 0.01 + y, dummy.position); dummy.scale.setScalar(c.size); dummy.rotation.set(0, way.turn(c.t) + c.turn, 0); dummy.updateMatrix(); people.setMatrixAt(i, dummy.matrix) }
  crowd.forEach((c, i) => { stand(c, i, 0); people.setColorAt(i, shirts[c.colour]) })

  // ---- the two marbles
  const size = 0.2, sphere = new T.SphereGeometry(size, 32, 24), glossy = c => new T.MeshPhysicalMaterial({ color: c, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 })
  const stripe = (colour, line) => { const s = sign(256, 128, (c, w, h) => { c.fillStyle = colour; c.fillRect(0, 0, w, h); c.fillStyle = line; c.fillRect(0, h * 0.42, w, h * 0.16) }); s.paint(); const m = glossy('#ffffff'); m.map = s.texture; return m }
  const you = put(sphere, stripe('#ff6a13', '#fffaf0')), market = put(sphere, stripe('#fffaf0', '#10223a'))
  const ring = new T.Mesh(new T.RingGeometry(0.8, 1, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false })); ring.renderOrder = 3; group.add(ring)

  // ---- state
  const points = 128; let old = [0], line = [0], wave = 1, count = points
  const timeOf = i => i >= count - 1 ? span : i / 2, spread = 0.72
  const lean3 = (a, b) => a * b <= 0 ? 0 : 3 * a * b / (a + b + (a > 0 ? Math.max(a, b) : Math.min(a, b))) // never overshoots a published point
  const value = (list, t) => { // a smooth curve through every published point
    const n = list.length, end = (n - 2) / 2, i = t >= end ? n - 2 : Math.max(0, Math.floor(t * 2)), a = timeOf(i), b = timeOf(i + 1), f = clamp((t - a) / (b - a)), p1 = list[i], p2 = list[i + 1], d = p2 - p1
    const m1 = i ? lean3(p1 - list[i - 1], d) : d, m2 = i + 2 < n ? lean3(d, list[i + 2] - p2) : d, f2 = f * f, f3 = f2 * f
    return (2 * f3 - 3 * f2 + 1) * p1 + (f3 - 2 * f2 + f) * m1 + (3 * f2 - 2 * f3) * p2 + (f3 - f2) * m2
  }
  const height = t => level + 0.1 + unit * (wave >= 1 ? value(line, t) : mix(value(old, t), value(line, t), smooth((wave * (1 + spread) - t / span * spread) / 1)))
  const depthOf = () => clamp(-Math.min(...line) * unit + 0.5, 1.25, most), topOf = () => Math.max(1, Math.max(...line) + 0.3), gateOf = () => level + Math.max(1.1, unit * value(line, open) + 0.95, unit * value(line, clamp(open + 3, 0, span)) + 0.8) + 0.62
  let gateNow = 0, time = span, goal = span, speed = 0, playing = false, held = false, idle = 9, near = 0, rolled = [0, 0], above = 0, splash = 1, cheer = 0, intro = 'wait', wide = false, dirty = true, fitted = '', home = null, aimed = null, lift = null, top = 1
  const view = { look: [0, 4, 0], tall: 9, wide: 22, yaw: -0.3, pitch: 0.36, fov: 24, swing: 0.5 }

  /** The whole landscape in the free area, whatever its shape. */
  function frame(w, h) {
    const shape = w / h, tight = smooth((1.3 - shape) / 0.35), yaw = mix(-0.7, 0.76, tight), pitch = mix(0.37, 0.5, tight), fov = mix(30, 34, tight), tan = Math.tan(fov * Math.PI / 360), low = most - depthOf()
    const toward = new T.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)), right = new T.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), high = new T.Vector3().crossVectors(toward, right), all = []
    for (let t = from; t <= to + 0.01; t += (to - from) / 24) { const top = Math.max(level + 0.95, ...[-1, 0, 1].map(d => level + 0.35 + unit * value(line, clamp(t + d, 0, span)))); for (const [s, y] of [[front + 0.24, low], [front, top], [back, low + 0.4], [back, level + 0.9]]) all.push(way.at(t, s, y)) }
    all.push(way.at(open, -1, gateOf() + 0.42), way.at(open, 1.4, gateOf() + 0.42), way.at(span + 1.5, shore, level + topOf() * unit + 0.2))
    const look = new T.Vector3(0, 3, 0); let wide = 24, tall = 10
    for (let k = 0; k < 14; k++) {
      // The camera's own angle covers the whole window; `reach` is the same distance that world.js will use.
      const reach = api.canvas / (2 * tan * Math.min(h / tall, w / wide)); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9
      for (const p of all) { spot.copy(p).sub(look); const z = reach / (reach - spot.dot(toward)), x = spot.dot(right) * z, y = spot.dot(high) * z; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
      look.addScaledVector(right, (x0 + x1) / 2).addScaledVector(high, (y0 + y1) / 2); wide = (x1 - x0) * 1.01; tall = (y1 - y0) * 1.01
    }
    return { look, wide, tall, yaw, pitch, fov, tight }
  }

  const end = () => { if (intro) { intro = null; wave = 1; dirty = true } } // the opening stops as soon as somebody touches anything

  const api = {
    group, view, canvas: 800,
    get time() { return time }, get playing() { return playing }, get span() { return span },
    /** Another strategy: the track moves to its new heights, from the past to today. */
    set(list, decades, still) {
      if (line.length === list.length && list.every((v, i) => v === line[i])) return
      old = line.length === list.length ? list.map((_, i) => (height(timeOf(i)) - level - 0.1) / unit) : list.map(() => 0); line = list; count = list.length; wave = still ? 1 : 0; dirty = true; fitted = ''
      plates.forEach((p, i) => { p.goal = decades[i]; if (still || p.value === null) { p.value = p.goal; p.face.paint(p.value); p.spin = 1 } else p.spin = -i * 0.09 })
    },
    go(t) { end(); playing = false; speed = 0; goal = clamp(t, 0, span); idle = 0 },
    grab() { end(); playing = false; held = true; speed = 0; goal = time; idle = 0 },
    pull(years) { goal = clamp(goal + years, 0, span); idle = 0 },
    let_go(v) { held = false; speed = clamp(v, -40, 40); idle = 0 },
    play(yes = true) { end(); playing = yes; speed = 0; if (yes) { if (time > span - 0.4) time = goal = 0; goal = time } idle = 0 },
    /** How many years one pixel is worth where the marble is. */
    perPixel: () => (near > 0.5 ? view.tall / 420 : view.wide / 1150) / way.year,
    night(yes) { water.envMapIntensity = yes ? 1 : 1.25; glow.value = yes ? 1.5 : 0; lamp.emissiveIntensity = yes ? 3 : 0; strip.material.emissiveIntensity = yes ? 0.22 : 0; if (yes) api.sun.intensity = 2.1 },
    update(dt, clock, { still, box: area, height: tall, real = dt }) {
      const place = api.stage.getBoundingClientRect(); api.canvas = tall
      const key = `${Math.round(place.width)}x${Math.round(place.height)}x${tall}`
      if (key !== fitted) { const again = fitted === ''; fitted = key; aimed = frame(place.width, place.height); if (!home || !again || still) home = aimed }
      if (home !== aimed) { const next = { ...aimed, look: home.look.clone().lerp(aimed.look, 1 - Math.exp(-3 * dt)) }; for (const k of ['wide', 'tall', 'yaw', 'pitch', 'fov', 'tight']) next[k] = ease(home[k], aimed[k], 3, dt); home = Math.abs(next.wide - aimed.wide) + Math.abs(next.tall - aimed.tall) < 0.004 ? aimed : next }
      if (still) { end(); wave = 1; time = goal; playing = false; speed = 0 }
      // The first time you arrive, the track rises out of the water while both marbles run through all the years.
      if (intro === 'wait') { if (area.top > tall * 0.45 || area.bottom < tall * 0.5) { old = line.map(() => 0); wave = 0; dirty = true } else intro = 0 }
      if (typeof intro === 'number') { intro = Math.min(1, intro + real / 3.4); wave = intro; time = goal = span * smooth((intro - 0.1) / 0.9); dirty = true; if (intro >= 1) { intro = null; cheer = 1 } }

      // ---- time
      idle += dt
      const from0 = time
      if (playing) { time = Math.min(span, time + real * span / 21); goal = time; idle = 0; if (time >= span) { playing = false; idle = 3; cheer = 1; on.stop?.() } }
      else { if (!held && Math.abs(speed) > 0.2) { goal = clamp(goal + speed * dt, 0, span); speed *= Math.exp(-2.6 * dt); idle = 0 } time = Math.abs(goal - time) < 0.002 ? goal : ease(time, goal, 14, dt) }
      const moved = (time - from0) * way.year; rolled[0] -= moved / size; rolled[1] -= moved / size
      on.time?.(playing || intro !== null ? time : goal)

      // ---- the tank is as deep, and the ruler as tall, as this strategy needs
      const deepGoal = most - depthOf(), topGoal = topOf(), gateGoal = gateOf(), quick = lift === null || still
      if (quick || Math.abs(lift - deepGoal) + Math.abs(top - topGoal) + Math.abs(gateNow - gateGoal) > 0.0005) {
        lift = quick ? deepGoal : ease(lift, deepGoal, 4, dt); top = quick ? topGoal : ease(top, topGoal, 4, dt); gateNow = quick ? gateGoal : ease(gateNow, gateGoal, 4, dt); dirty = true
        tray.position.y = api.ground.position.y = lift
        for (const m of [bank, tank]) { m.scale.y = (most - lift + 0.06) / (most + 0.06); m.position.y = level * (1 - m.scale.y) }
        mast.position.y = base + lift - 0.02; mast.scale.y = level + top * unit - mast.position.y; knobTop.position.y = level + top * unit + 0.1
        for (const m of marks) m.g.visible = m.v < top && m.v * unit > lift - most + 0.12
        for (const { leg, ring, high } of legs) { ring.position.y = high ? land : base + lift; leg.position.y = ring.position.y; leg.scale.y = gateNow - ring.position.y }
        board.position.y = gateNow
      }

      // ---- the track
      if (wave < 1 && intro === null) { wave = Math.min(1, wave + dt / 1.5); dirty = true }
      if (dirty) {
        dirty = wave < 1; track.shapeTo(height)
        stands.forEach((t, i) => {
          const h = Math.min(height(t), height(Math.max(0, t - 0.4)) + 0.02, height(Math.min(span, t + 0.4)) + 0.02) - 0.15; way.at(t, mine, base + lift - 0.02, dummy.position); dummy.rotation.set(0, 0, 0)
          dummy.scale.set(1, Math.max(0.01, h - base - lift), 1); dummy.updateMatrix(); posts.setMatrixAt(i, dummy.matrix)
          dummy.scale.set(1, 1, 1); dummy.updateMatrix(); shoes.setMatrixAt(i, dummy.matrix); dummy.position.y = h - 0.02; dummy.updateMatrix(); caps.setMatrixAt(i, dummy.matrix)
        })
        posts.instanceMatrix.needsUpdate = caps.instanceMatrix.needsUpdate = shoes.instanceMatrix.needsUpdate = true
      }
      for (const p of plates) if (p.spin < 1) { p.spin = still ? 1 : Math.min(1, p.spin + dt / 0.55); if (p.spin >= 0.25 && p.value !== p.goal) { p.value = p.goal; p.face.paint(p.value) } p.flap.rotation.x = smooth(p.spin) * Math.PI * 2 }

      // ---- marbles
      const y = height(time), a = Math.min(time, span - 0.05), heading = way.turn(a), sit = size - 0.005
      way.at(time, mine, y + sit, you.position); way.at(time, theirs, level + 0.05 + sit, market.position)
      for (const [m, r] of [[you, rolled[0]], [market, rolled[1]]]) { m.rotation.order = 'YZX'; m.rotation.set(Math.PI / 2, heading, r) }
      const now = y - level > 0; if (now !== above && Math.abs(time - from0) > 0.001) { splash = 0; way.at(time, mine, level + 0.012, ring.position) } above = now
      if (splash < 1) { splash = Math.min(1, splash + dt / 0.9); ring.scale.setScalar(0.2 + splash * 0.75) } ring.material.opacity = (1 - splash) * 0.8
      // People hop when the marbles pass.
      let hopped = false; cheer = value(line, span) > 0 && !still ? Math.max(0, cheer - dt / 2.4) : 0
      crowd.forEach((c, i) => { const to = still ? 0 : Math.max(smooth(cheer * 2), clamp(1 - Math.abs(c.t - time) / 1.5) * (Math.abs(time - from0) > 0.004 ? 1 : 0)); c.hop = ease(c.hop, to, 6, dt); const h = c.hop > 0.01 ? Math.abs(Math.sin(clock * 9 + i * 1.7)) * 0.16 * c.hop : 0; if (h || c.up) { stand(c, i, h); hopped = true } c.up = h })
      if (hopped) people.instanceMatrix.needsUpdate = true
      if (!still) tide.value = clock * 0.9

      // ---- the camera: a drone beside the marbles, or the whole landscape
      const follow = !still && (playing || held || idle < 4) ? 1 : 0; near = ease(near, follow, follow ? 2.6 : 1.6, dt); if (Math.abs(near - follow) < 0.0005) near = follow
      if (wide !== near > 0.4) on.near?.(wide = near > 0.4)
      const k = smooth(near), p = way(clamp(time + 0.6, 0, span)), narrow = home.tight
      const side = { x: -p.tx * mix(0.78, 0.9, narrow) - p.tz * 0.62, z: -p.tz * mix(0.78, 0.9, narrow) + p.tx * 0.62 }, yaw = Math.atan2(side.x, side.z)
      way.at(Math.min(span + 1, time + mix(3.4, 2.2, narrow)), mix(mine, theirs, 0.35), mix(level + 0.35, Math.min(level + 0.6, y), 0.55), other)
      const close = mix(4.6, 5.2, narrow)
      view.look = [mix(home.look.x, other.x, k), mix(home.look.y, other.y, k), mix(home.look.z, other.z, k)]
      view.tall = Math.exp(mix(Math.log(home.tall), Math.log(close), k)); view.wide = Math.exp(mix(Math.log(home.wide), Math.log(mix(5.2, 3.4, narrow)), k))
      view.yaw = mix(home.yaw, yaw, k) + (still ? 0 : Math.sin(clock * 0.35) * 0.025 * (1 - k)); view.pitch = mix(home.pitch, 0.3, k); view.swing = mix(0.45, 0.6, k)
      api.camera.fov = mix(home.fov, 40, k); for (const g of signs) g.rotation.y = view.yaw * 0.85

      // ---- the lamp follows, so that shadows stay sharp
      const reach = mix(13, 6.5, k), sun = api.sun, grid = reach / 1024 * 4, tx = Math.round(view.look[0] / grid) * grid, tz = Math.round(view.look[2] / grid) * grid
      sun.position.set(tx - 9, 21, tz + 13); sun.target.position.set(tx, 2.5, tz)
      const eye = sun.shadow.camera; if (eye.right !== reach) { Object.assign(eye, { left: -reach, right: reach, top: reach * 0.8, bottom: -reach * 0.8, near: 1, far: 60 }); eye.updateProjectionMatrix() }
    },
    /** Where your marble is on the screen, in pixels from the top left of the window. */
    marble(out) { spot.copy(you.position).setY(you.position.y + 0.3).project(api.camera); out.x = (spot.x + 1) / 2; out.y = (1 - spot.y) / 2; return out },
    busy: () => wave < 1 || playing
  }
  group.traverse(o => { if (o.material?.clearcoat && o.material !== water && o.material !== basin) o.material.onBeforeCompile = lacquer })
  return api
}
