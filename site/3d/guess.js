// Skill or luck? Two painted wooden mountains on turntables: one is a real strategy, the other is coin flips.
// White is above the market, blue is below it. Press a button: the fake spins round and shows its cardboard back and the
// coins that made it. Guess wrong and the button jumps off on a spring. After five rounds, 32 coins guess too.
import { T, backOut, clamp, colours, ease, enamel, metal, mix, model, random, shadows, sign, smooth, spring } from './kit.js'
import { back as cardArt, face as coinArt, grain } from './guess-art.js'

const half = 1.42, shift = 0.22, deep = 0.2, round = 0.075                   // the mountain: half its width, how far it stands to the inside, half its depth, its bevel
const fat = 0.052, lip = 0.03                                                // the lacquer line: its radius, how far it stands out
const low = 0.34, deck = 1.16, floor = 0.1                                   // lowest point, plinth height, tray
const railZ = deep - 0.012, panel = { y: 0.6, z: 0.955, button: -1.1 }
const beat = 0.5, landing = 1.05                                             // seconds: suspense, until the coins lie still
const wide = { look: [0, 1.62, 0], tall: 3.95, wide: 9.05, yaw: 0, pitch: 0.23 }
const narrow = { look: [0, 3.17, 0], tall: 6.95, wide: 4.15, yaw: 0.07, pitch: 0.2 }
const toldWide = { look: [0, 1.95, 0], tall: 4.8, wide: 9.05, yaw: 0, pitch: 0.21 }
const toldNarrow = { look: [0, 3.25, 0], tall: 7.15, wide: 4.15, yaw: 0.07, pitch: 0.2 }
const finalWide = { look: [0, 1.42, 0], tall: 3.8, wide: 7.4, yaw: 0, pitch: 0.24 }
const finalNarrow = { look: [0, 2.5, 0], tall: 5.6, wide: 6.5, yaw: 0, pitch: 0.26 }

/** A flat slab with round corners, lying down: w along x, d along z, its underside on y=0. */
function slab(w, d, r, h, bevel = 0.05, steps = 4) {
  const s = new T.Shape(), x = w / 2 - bevel, y = d / 2 - bevel; r = Math.min(r, x, y)
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2)
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5)
  return new T.ExtrudeGeometry(s, { depth: h - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: steps, curveSegments: 12 }).rotateX(-Math.PI / 2).translate(0, bevel, 0)
}
const ring = (r, tube, arc = 48) => new T.TorusGeometry(r, tube, 12, arc)
const turned = (profile, n = 40) => new T.LatheGeometry(profile.map(p => new T.Vector2(...p)), n)
const text = (c, words, x, y, px, room, colour) => { c.fillStyle = colour; do c.font = `600 ${px}px Outfit, sans-serif`; while (c.measureText(words).width > room && (px -= 2) > 16); c.fillText(words, x, y) }
/** Several parts as one: [geometry, x, y, z, colour]. One part, one draw call. */
function fuse(parts) {
  return T.mergeGeometries(parts.map(([shape, x = 0, y = 0, z = 0, colour]) => {
    const g = shape.index ? shape.toNonIndexed() : shape.clone(); g.deleteAttribute('uv'); g.translate(x, y, z)
    if (colour) { const c = new T.Color(colour), n = g.attributes.position.count, list = new Float32Array(n * 3); for (let i = 0; i < n; i++) list.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new T.BufferAttribute(list, 3)) }
    return g
  }))
}

// ---- the mountain. Columns from left to right; more of them at the ends, for the round edges.
const inner = 254, tips = 6, xs = Array.from({ length: inner + 1 }, (_, i) => mix(-half, half, i / inner))
const capX = [...Array.from({ length: tips }, (_, i) => -half - fat * Math.cos(i / tips * Math.PI / 2)), ...xs, ...Array.from({ length: tips }, (_, i) => half + fat * Math.sin((i + 1) / tips * Math.PI / 2))]
const bodyLeft = Array.from({ length: tips }, (_, i) => { const a = i / tips * Math.PI / 2; return { x: -half + round * (1 - Math.cos(a)), z: deep - round * (1 - Math.sin(a)), nx: -Math.cos(a), nz: Math.sin(a) } })
const bodyCols = [...bodyLeft, ...xs.filter(x => Math.abs(x) <= half - round).map(x => ({ x, z: deep, nx: 0, nz: 1 })), ...bodyLeft.map(p => ({ ...p, x: -p.x, nx: -p.nx })).reverse()]

export async function guess(on) {
  const props = await model('tokens'), group = new T.Group(), hot = []
  const toys = enamel('#ffffff', { vertexColors: true }), brass = metal('#ffc766', { roughness: 0.2 })
  const { colour: cardMap, bump: cardBump } = cardArt(), card = new T.MeshStandardMaterial({ map: cardMap, bumpMap: cardBump, bumpScale: 3.2, roughness: 0.93 }), wood = grain()
  const strut = new T.MeshStandardMaterial({ color: '#c08d50', roughness: 0.92 })
  const matrix = new T.Matrix4(), at = new T.Vector3(), turn = new T.Quaternion(), grow = new T.Vector3(), angles = new T.Euler()
  const mesh = (geometry, material, parent, x = 0, y = 0, z = 0) => { const m = new T.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m }
  const small = (...a) => { const m = mesh(...a); m.castShadow = false; return m }
  const signs = [], lit = map => { const m = new T.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.6, side: T.DoubleSide }); signs.push(m); return m }
  const printed = (map, more) => new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, ...more })

  // ---- the mountain: one thick piece of painted wood with a moulded line of orange lacquer on top
  // One plank for every ten years. The ends show the layers of the plywood, or, on the fake, the waves inside the card.
  const pitch = 10 / (on.through - on.from) * half * 2, first = -half + (Math.ceil(on.from / 10) * 10 - on.from) / 10 * pitch
  const paint = (level, bare) => {
    const m = enamel('#ffffff', { roughness: 0.42, clearcoat: 0.75, clearcoatRoughness: 0.2, bumpMap: wood, bumpScale: 0.35 })
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { level, bare, planks: { value: new T.Vector2(first, pitch) }, above: { value: new T.Color('#fff6e6') }, below: { value: new T.Color('#1d74b8') }, bottom: { value: new T.Color('#0b3a68') }, birch: { value: new T.Color('#f0cd94') }, glue: { value: new T.Color('#b57c42') }, brown: { value: new T.Color('#c4935a') } })
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float drop; varying float vDrop, vEnd; varying vec3 vSpot, vRight;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDrop = drop; vSpot = position; vEnd = abs(normal.x); vRight = normalMatrix * vec3(1., 0., 0.);')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float level, bare; uniform vec2 planks; uniform vec3 above, below, bottom, birch, glue, brown; varying float vDrop, vEnd; varying vec3 vSpot, vRight;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float soft = fwidth(vSpot.y) * .8, away = mod(vSpot.x - planks.x + planks.y * .5, planks.y) - planks.y * .5, wide = .017 + fwidth(vSpot.x) * .5;
          float groove = (1. - smoothstep(wide * .35, wide, abs(away))) * step(vEnd, .5), end = step(.999, vEnd);
          vec3 painted = mix(mix(bottom, below, clamp(vSpot.y / max(level, .5), 0., 1.)), above, smoothstep(level - soft, level + soft, vSpot.y));
          painted *= 1. - .5 * groove;
          float ply = fract((vSpot.z / ${(deep - round).toFixed(4)} * .5 + .5) * 2.5), wave = smoothstep(.16, .05, abs(fract(vSpot.z * 8. + .5) - .5 - .36 * sin(vSpot.y * 62.)));
          vec3 cut = mix(birch, glue, smoothstep(.5, .56, ply) * (1. - smoothstep(.94, 1., ply)) * .62), rough = brown * mix(.45, 1.18, wave);
          float raw = bare * max(end, step(vSpot.z, -.03));
          diffuseColor.rgb = mix(mix(painted, cut, end), rough, raw) * mix(.55, 1., smoothstep(0., .3, vSpot.y)) * mix(.66, 1., smoothstep(.05, .17, vDrop));
          float bare2 = max(raw, end * .8);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .85, bare2);')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + normalize(vRight) * -sign(away) * groove * .9);')
        .replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\nclearcoatNormal = normalize(mix(clearcoatNormal, normal, groove));')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= 1. - bare2;')
    }
    m.customProgramCacheKey = () => 'mountain'; return m
  }
  /** `bare`: seen from behind, only the front half was ever painted. */
  const lacquer = bare => {
    const m = enamel(colours.orange, { roughness: 0.2, clearcoatRoughness: 0.06 })
    m.onBeforeCompile = s => {
      s.uniforms.bare = bare; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float bare; varying vec3 vSpot;')
        .replace('#include <color_fragment>', '#include <color_fragment>\nfloat raw = bare * step(vSpot.z, -.05 + .022 * sin(vSpot.x * 31.) + .014 * sin(vSpot.x * 83.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.56, .33, .13), raw);')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .95, raw);')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= 1. - raw;')
    }
    m.customProgramCacheKey = () => 'lacquer'; return m
  }
  const grid = (columns, ringSize, closed) => { const list = []; for (let i = 0; i < columns - 1; i++) for (let k = 0; k < ringSize - (closed ? 0 : 1); k++) { const a = i * ringSize + k, b = i * ringSize + (k + 1) % ringSize; list.push(a, a + ringSize, b + ringSize, a, b + ringSize, b) } return list }
  function mountain(parent, level, bare) {
    const bn = bodyCols.length, place = new Float32Array((bn * 4 + 8) * 3), facing = new Float32Array((bn * 4 + 8) * 3), drop = new Float32Array(bn * 4 + 8), flatUv = new Float32Array((bn * 4 + 8) * 2)
    // body: front strip, back strip, two flat ends
    const face = [], rear = []
    bodyCols.forEach((c, i) => {
      for (let k = 0; k < 4; k++) { const j = i * 4 + k, s = k < 2 ? 1 : -1; place.set([c.x, 0, c.z * s], j * 3); facing.set([c.nx, 0, c.nz * s], j * 3); flatUv.set([(c.x + half) / (half * 2), 0], j * 2) }
      if (i < bn - 1) { const a = i * 4, straight = c.nz === 1; face.push(a, a + 4, a + 5, a, a + 5, a + 1); (straight ? rear : face).push(a + 2, a + 6, a + 7, a + 2, a + 7, a + 3) }
    })
    const e = bn * 4, z = deep - round
    ;[-1, 1].forEach((s, n) => [[z, 0], [z, 1], [-z, 0], [-z, 1]].forEach(([zz], k) => { const j = e + n * 4 + k; place.set([s * half, 0, zz], j * 3); facing.set([s, 0, 0], j * 3); flatUv.set([zz, 0], j * 2) }))
    face.push(e, e + 1, e + 3, e, e + 3, e + 2, e + 4, e + 7, e + 5, e + 4, e + 6, e + 7)
    const pa = new T.BufferAttribute(place, 3).setUsage(T.DynamicDrawUsage), na = new T.BufferAttribute(facing, 3), da = new T.BufferAttribute(drop, 1).setUsage(T.DynamicDrawUsage), ua = new T.BufferAttribute(flatUv, 2).setUsage(T.DynamicDrawUsage)
    const shape = list => { const g = new T.BufferGeometry(); g.setAttribute('position', pa); g.setAttribute('normal', na); g.setAttribute('drop', da); g.setAttribute('uv', ua); g.setIndex(list); return g }
    const body = [mesh(shape(face), paint(level, bare), parent), mesh(shape(rear), card, parent)]
    // the line: a rounded bar, as deep as the wood and a little more
    const q = 4, size = q * 4, cn = capX.length, spots = new Float32Array(cn * size * 3), normals = new Float32Array(cn * size * 3), line = new T.BufferGeometry(), sp = new T.BufferAttribute(spots, 3).setUsage(T.DynamicDrawUsage), sn = new T.BufferAttribute(normals, 3).setUsage(T.DynamicDrawUsage)
    line.setAttribute('position', sp); line.setAttribute('normal', sn); line.setIndex(grid(cn, size, true)); const cap = mesh(line, lacquer(bare), parent)
    for (const m of [...body, cap]) m.frustumCulled = false
    const step = half * 2 / inner, reach = Math.ceil(fat / step), up = new Float32Array(cn), down = new Float32Array(cn)
    const height = (h, x) => { const p = clamp((x + half) / (half * 2)) * inner, i = Math.min(inner - 1, Math.floor(p)); return mix(h[i], h[i + 1], p - i) }
    return h => {
      const put = (j, y, all) => { place[j * 3 + 1] = y; drop[j] = all - y; flatUv[j * 2 + 1] = y / 2.5 }
      bodyCols.forEach((c, i) => { const y = height(h, c.x); put(i * 4, 0, y); put(i * 4 + 1, y, y); put(i * 4 + 2, y, y); put(i * 4 + 3, 0, y) })
      ;[0, inner].forEach((i, n) => { for (let k = 0; k < 4; k++) put(e + n * 4 + k, k % 2 ? h[i] : 0, h[i]) })
      pa.needsUpdate = da.needsUpdate = ua.needsUpdate = true
      // Rolling a small ball along the line gives the lacquer its shape: exactly the line, only thick.
      for (let i = 0; i < cn; i++) {
        const x = capX[i], c = Math.round((x + half) / step); let u = -9, d = 9
        for (let j = Math.max(0, c - reach - 1); j <= Math.min(inner, c + reach + 1); j++) { const dx = xs[j] - x, r = fat * fat - dx * dx; if (r < -1e-9) continue; const s = Math.sqrt(Math.max(0, r)); u = Math.max(u, h[j] + s); d = Math.min(d, h[j] - s) }
        up[i] = u; down[i] = d
      }
      for (let i = 0; i < cn; i++) {
        const r = Math.max(0.0005, Math.min(fat, (up[i] - down[i]) / 2)), w = deep + lip - r
        const a = Math.max(0, i - 1), b = Math.min(cn - 1, i + 1), run = Math.max(1e-4, capX[b] - capX[a]), su = clamp((up[b] - up[a]) / run, -6, 6), sd = clamp((down[b] - down[a]) / run, -6, 6)
        for (let k = 0; k < size; k++) {
          // four rounded corners: top front, top back, bottom back, bottom front
          const corner = Math.floor(k / q), t = (corner + (k % q) / (q - 1)) * Math.PI / 2, cz = Math.cos(t), sy = Math.sin(t), j = (i * size + k) * 3, front = corner === 0 || corner === 3, top = corner < 2
          spots[j] = capX[i]; spots[j + 1] = (top ? up[i] - r : down[i] + r) + sy * r; spots[j + 2] = (front ? w : -w) + cz * r
          const nx = i < tips ? -1 : i >= cn - tips ? 1 : -sy * (top ? su : sd), l = Math.hypot(nx, sy, cz) || 1; normals[j] = nx / l; normals[j + 1] = sy / l; normals[j + 2] = cz / l
        }
      }
      sp.needsUpdate = sn.needsUpdate = true
    }
  }

  // Soft dark halo where something heavy stands on the floor.
  const halo = sign(256, 128, (c, w, h) => { c.save(); c.scale(1, h / w); const g = c.createRadialGradient(w / 2, w / 2, w * 0.2, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(4,38,66,.62)'); g.addColorStop(0.55, 'rgba(4,38,66,.3)'); g.addColorStop(1, 'rgba(4,38,66,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); c.restore() }); halo.paint()
  const haloPaint = printed(halo.texture), ground = (parent, w, d, z = 0) => { const m = small(new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), haloPaint, parent, 0, 0.006, z); m.receiveShadow = false; m.renderOrder = -1; return m }
  const rack = mesh(fuse([[new T.CylinderGeometry(0.06, 0.06, 3.3, 20), -1.72, 1.65, -0.78], [new T.CylinderGeometry(0.06, 0.06, 3.3, 20), 1.72, 1.65, -0.78]]), brass, group)

  // ---- shared shapes
  const long = 3.28, high = 0.86, bodyShape = fuse([[slab(3.96, 1.98, 0.3, 0.2, 0.055, 5), 0, 0, 0, colours.orange], [slab(3.82, 1.86, 0.25, deck - 0.22, 0.09, 6), 0, 0.17, 0, colours.cream], [slab(3.5, 1.58, 0.2, 0.02, 0.004, 1), 0, deck - 0.005, 0, '#fff4dd'], [slab(long, high, high / 2, 0.05, 0.004, 1).rotateX(Math.PI / 2), 0, panel.y, panel.z - 0.02, '#102b4a'], [new T.CylinderGeometry(0.4, 0.4, 0.05, 48).rotateX(Math.PI / 2), panel.button, panel.y, panel.z + 0.012, '#08182b']])
  const trimShape = fuse([[slab(3.58, 1.66, 0.22, 0.07, 0.025), 0, deck - 0.07, 0], [new T.CylinderGeometry(0.6, 0.6, 0.12, 48), 0, deck + 0.02, 0], [slab(long + 0.1, high + 0.1, high / 2 + 0.05, 0.05, 0.02).rotateX(Math.PI / 2), 0, panel.y, panel.z - 0.03], [ring(0.41, 0.036, 64), panel.button, panel.y, panel.z + 0.035]])
  const trayShape = fuse([[slab(3.46, 1.52, 0.26, floor, 0.035), 0, 0, 0, '#17304f']])
  const dome = turned([[0.345, 0], [0.345, 0.09], [0.333, 0.145], [0.295, 0.19], [0.22, 0.215], [0.12, 0.226], [0, 0.229]], 56).rotateX(Math.PI / 2); { const uv = dome.attributes.uv, p = dome.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 0.72 + 0.5, p.getY(i) / 0.72 + 0.5) }
  const coil = new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({ length: 90 }, (_, i) => new T.Vector3(Math.cos(i / 89 * Math.PI * 14) * 0.17, Math.sin(i / 89 * Math.PI * 14) * 0.17, i / 89))), 260, 0.022, 7)
  // the years: raised cream letters on the sloped front of the tray, a brass-coloured mark for every ten years
  const span = on.through - on.from, years = height => { const s = sign(2048, 180, (c, w, h) => {
    c.fillStyle = height ? '#555' : '#17304f'; c.fillRect(0, 0, w, h); c.textBaseline = 'middle'; const ink = height ? '#fff' : '#fff1d6', edge = 0.0195 * w, x = year => mix(edge, w - edge, (year - on.from) / span)
    for (let y = Math.ceil(on.from / 10) * 10; y < on.through; y += 10) { c.fillStyle = height ? '#fff' : '#f0b548'; if (x(y) > 300 && x(y) < w - 330) { c.beginPath(); c.roundRect(x(y) - 5, h * 0.26, 10, h * 0.48, 5); c.fill() } }
    c.textAlign = 'left'; text(c, String(Math.floor(on.from)), edge * 1.1, h * 0.54, 150, w, ink); c.textAlign = 'right'; text(c, String(Math.floor(on.through)), w - edge * 1.1, h * 0.54, 150, w, ink)
  }); s.paint(); return s.texture }
  const lipShape = new T.RoundedBoxGeometry(half * 2 + 0.12, 0.265, 0.08, 3, 0.03).rotateX(-0.62), lipPaint = enamel('#ffffff', { map: years(false), bumpMap: years(true), bumpScale: 5, roughness: 0.8, clearcoat: 0.12, clearcoatRoughness: 0.6, envMapIntensity: 0.6 })
  const plate = sign(640, 330, (c, w, h) => { c.fillStyle = '#e9b44c'; c.fillRect(0, 0, w, h); c.fillStyle = colours.ink; c.beginPath(); c.roundRect(24, 24, w - 48, h - 48, 30); c.fill(); c.textAlign = 'center'; c.textBaseline = 'middle'; text(c, 'The', w / 2, h * 0.32, 116, w, '#ffffff'); text(c, 'market', w / 2, h * 0.66, 138, w - 90, '#ffffff') }); plate.paint()
  const platePaint = enamel('#ffffff', { map: plate.texture, roughness: 0.7, clearcoat: 0.25, clearcoatRoughness: 0.5 })
  // coins: a cast face with a raised rim, heads on one side and tails on the other
  const faces = coinArt(), coinShape = (thick, r = 1) => {
    const g = turned([[0, 0], [0.84, 0], [0.86, 0.02 / thick], [0.95, 0.02 / thick], [1, -0.03 / thick]].map(([a, b]) => [a * r, thick * (0.5 + b)]).reverse(), 36), under = g.clone().rotateX(Math.PI), rim = new T.CylinderGeometry(r, r, thick * 0.94, 88, 1, true).toNonIndexed()
    ;[g, under].forEach((part, n) => { const p = part.attributes.position, uv = part.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (n ? 0.75 : 0.25) - p.getX(i) / r * 0.244, 0.5 + (n ? -1 : 1) * p.getZ(i) / r * 0.488) })
    { const n = rim.attributes.normal, p = rim.attributes.position; for (let i = 0; i < n.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)) + (Math.floor(i / 6) % 2 ? 0.42 : -0.42); n.setXYZ(i, Math.sin(a), 0, Math.cos(a)) } } // a milled edge
    { const uv = rim.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.012 + uv.getX(i) * 0.001, 0.02) }
    return T.mergeGeometries([g, under, rim].map(x => x.index ? x.toNonIndexed() : x))
  }
  const gilt = metal('#ffffff', { map: faces.colour, bumpMap: faces.bump, bumpScale: 3, roughness: 0.24, metalness: 0.95 })
  const tossed = coinShape(0.09, 0.31)
  // a paper label, stuck on the card
  const stamp = sign(1024, 500, (c, w, h, n) => {
    const r = random(21); c.beginPath(); for (let i = 0; i <= 40; i++) c.lineTo(20 + i * (w - 40) / 40, 44 + r() * 7); for (let i = 0; i <= 18; i++) c.lineTo(w - 20 - r() * 6, 48 + i * (h - 70) / 18); for (let i = 40; i >= 0; i--) c.lineTo(20 + i * (w - 40) / 40, h - 22 - r() * 12); c.closePath(); c.fillStyle = '#fff7e4'; c.fill()
    c.save(); c.translate(w / 2, h * 0.44); c.rotate(-0.045); c.strokeStyle = '#b5190d'; c.lineWidth = 16; c.beginPath(); c.roundRect(-w * 0.42, -h * 0.25, w * 0.84, h * 0.5, 30); c.stroke(); c.lineWidth = 5; c.beginPath(); c.roundRect(-w * 0.397, -h * 0.21, w * 0.794, h * 0.42, 20); c.stroke()
    c.textAlign = 'center'; c.textBaseline = 'middle'; text(c, 'Coin flips', 0, 10, 176, w * 0.76, '#b5190d')
    const dust = random(3); for (let i = 0; i < 380; i++) { c.fillStyle = `rgba(255,247,228,${0.3 + dust() * 0.6})`; c.beginPath(); c.arc((dust() - 0.5) * w * 0.9, (dust() - 0.5) * h * 0.5, dust() * 3.4, 0, 7); c.fill() } c.restore() // worn ink
    c.save(); c.translate(w * 0.17, h * 0.84); c.rotate(-0.015); c.fillStyle = '#4a4440'; c.font = '500 66px Outfit, sans-serif'; c.textBaseline = 'middle'; let x = 0; const hand = random(8); for (const letter of `${n} tosses, up or down`) { c.save(); c.translate(x, (hand() - 0.5) * 7); c.rotate((hand() - 0.5) * 0.14); c.fillText(letter, 0, 0); c.restore(); x += c.measureText(letter).width * 1.02 } c.restore()
    c.save(); c.translate(w / 2, 34); c.rotate(0.03); c.fillStyle = 'rgba(240,206,128,.92)'; c.fillRect(-120, -32, 240, 66); c.restore()
  })
  const flagArt = sign(768, 256, (c, w, h) => { c.fillStyle = colours.ink; c.fillRect(0, 0, w, h); c.fillStyle = colours.orange; c.fillRect(0, h - 26, w, 26); c.strokeStyle = '#ffe2bd'; c.lineWidth = 5; c.strokeRect(9, 9, w - 18, h - 42); c.textAlign = 'center'; c.textBaseline = 'middle'; text(c, 'Real strategy', w / 2, h * 0.47, 112, w - 80, '#ffffff') }); flagArt.paint()
  const spillArt = sign(256, 112, (c, w, h) => { const x = w * 0.279; const g = c.createRadialGradient(x, h / 2, 10, x, h / 2, w * 0.72); g.addColorStop(0, 'rgba(255,96,0,1)'); g.addColorStop(0.5, 'rgba(255,80,0,.62)'); g.addColorStop(1, 'rgba(255,106,19,0)'); c.fillStyle = g; c.beginPath(); c.roundRect(0, 0, w, h, h / 2); c.fill() }); spillArt.paint()
  const button = letter => { const s = sign(256, 256, (c, w) => { c.fillStyle = '#ff6a13'; c.fillRect(0, 0, w, w); c.textAlign = 'center'; c.textBaseline = 'middle'; text(c, letter, w / 2, w * 0.54, 184, w, '#ffffff') }); s.paint(); return s.texture }

  const apart = n => [0, 0, 0.92, 0.7, 0.541][n] // room for each idea on the panel: the fewer, the bigger

  // ---- one plinth with its turntable
  const stands = ['A', 'B'].map((letter, side) => {
    const root = new T.Group(), spin = new T.Group(), d = side ? 1 : -1; group.add(root); root.add(spin); spin.position.y = deck + 0.07
    mesh(bodyShape, toys, root); small(trimShape, brass, root); const shade = ground(root, 5.2, 3.1)
    mesh(trayShape, toys, spin); const hill = new T.Group(); hill.position.set(-d * shift, floor, 0); spin.add(hill)
    small(lipShape, lipPaint, hill, 0, 0.085, 0.62)
    const level = { value: low }, bare = { value: 0 }, draw = mountain(hill, level, bare)
    // the market: a brass rail across the front, with a name plate at its outer end
    const rail = new T.Group(); hill.add(rail); const endX = d * (half + 0.49), inX = -d * (half + 0.1), a = Math.min(endX, inX), b = Math.max(endX, inX)
    mesh(fuse([[new T.CylinderGeometry(0.027, 0.027, b - a, 14).rotateZ(Math.PI / 2), (a + b) / 2, 0, railZ], [new T.SphereGeometry(0.05, 18, 12), inX, 0, railZ]]), brass, rail)
    mesh(new T.RoundedBoxGeometry(0.72, 0.37, 0.09, 3, 0.03), platePaint, rail, endX, 0, railZ)
    const posts = [endX, inX].map(x => mesh(new T.CylinderGeometry(0.022, 0.022, 1, 12).translate(0, -0.5, 0), brass, rail, x, 0, railZ))
    // the big button, on a spring
    const push = new T.Group(); push.position.set(panel.button, panel.y, panel.z); root.add(push)
    const glowPaint = new T.MeshPhysicalMaterial({ map: button(letter), roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.08, emissive: '#ff5a00', emissiveIntensity: 0 }), knob = mesh(dome, glowPaint, push), wire = mesh(coil, metal('#eef2f5', { roughness: 0.2 }), push); wire.visible = false
    const words = sign(1024, 340, (c, w, h, kind, names) => {
      c.textBaseline = 'middle'; c.textAlign = 'left'
      if (kind === 'ask') return text(c, 'is real', 40, h * 0.52, 250, w - 60, '#ffffff')
      if (kind === 'fake') return text(c, 'is a fake', 30, h * 0.53, 190, w - 60, '#ffc9a6')
      if (kind === 'gotcha') return text(c, 'got you!', 30, h * 0.53, 200, w - 60, '#ffc53d')
      if (names.length === 1) return text(c, names[0], w * 0.36, h * 0.53, 150, w * 0.62, '#ffffff')
      c.textAlign = 'center'; names.forEach((name, i) => text(c, name, w / 2 + (i - (names.length - 1) / 2) * w * apart(names.length) / 2.2, h * 0.885, [0, 0, 82, 70, 56][names.length], w * (apart(names.length) / 2.2 - 0.012), '#ffffff'))
    })
    const label = small(new T.PlaneGeometry(2.2, 0.7305), printed(words.texture), root, 0.45, panel.y, panel.z + 0.045); label.receiveShadow = false; words.paint('ask')
    const spill = small(new T.PlaneGeometry(1.9, 0.84), printed(spillArt.texture, { blending: T.AdditiveBlending, opacity: 0 }), root, panel.button + 0.42, panel.y, panel.z + 0.037); spill.receiveShadow = false
    // behind the scenery: only shown once the turntable has turned
    const stage = new T.Group(); hill.add(stage); stage.visible = false
    const wedge = new T.Shape(); wedge.moveTo(0, 0); wedge.lineTo(0.42, 0); wedge.lineTo(0.36, 0.09); wedge.lineTo(0.06, 0.94); wedge.lineTo(0, 1); wedge.lineTo(0, 0)
    const wedges = new T.ExtrudeGeometry(wedge, { depth: 0.05, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-0.025, 0, -deep), props3 = [-1, 1].map(s => mesh(wedges, strut, stage, s * 1.2))
    const decal = small(new T.PlaneGeometry(1.4, 0.684).rotateY(Math.PI), new T.MeshStandardMaterial({ map: stamp.texture, alphaTest: 0.5, roughness: 0.9 }), stage, 0, 0, -deep - lip - 0.03)
    const coins = new T.InstancedMesh(tossed, gilt, 4); coins.castShadow = coins.receiveShadow = true; coins.frustumCulled = false; coins.visible = false; hill.add(coins)
    // the name flag
    const flag = new T.Group(); hill.add(flag); flag.visible = false
    const pole = mesh(new T.CylinderGeometry(0.028, 0.028, 1, 16).translate(0, 0.5, 0), brass, flag), tip = mesh(new T.SphereGeometry(0.062, 20, 14), brass, flag)
    const cloth = new T.PlaneGeometry(1.32, 0.42, 20, 1), flat = cloth.attributes.position.array.slice(), sheet = mesh(cloth, lit(flagArt.texture), flag)
    const tokens = ['r', 'c', 'p', 'q'].map(id => { const t = new T.Group(); t.add(shadows(props.getObjectByName(`Token_${id}`).clone(), false)); t.children[0].position.set(0, 0, 0); t.children[0].rotation.set(0, 0, 0); t.rotation.x = Math.PI / 2; t.visible = false; root.add(t); return { id, object: t } })
    const pad = mesh(new T.BoxGeometry(3.95, 3.3, 2.0), new T.MeshBasicMaterial({ visible: false }), root, 0, 1.65); pad.castShadow = pad.receiveShadow = false; pad.userData.action = { side }; hot.push(pad)
    const flatLine = () => new Float32Array(inner + 1).fill(0.12)
    return { side, d, letter, shade, spill, label, root, spin, hill, draw, level, bare, rail, posts, push, knob, wire, glowPaint, words, stage, props3, decal, coins, flag, pole, tip, sheet, cloth, flat, tokens, from: flatLine(), to: flatLine(), heights: flatLine(), age: 9, angle: [0, 0], goal: 0, press: [0, 0], jump: [0, 0], lean: 0, over: 0, up: [0, 0], real: false, flagAt: [1, 1], best: [0, 0.5], zero: [low, 0], zeroGoal: low, count: 0, near: 0, shown: '' }
  })

  // ---- the end: the 32 ways five coins can fall
  const end = new T.Group(); group.add(end); end.visible = false
  const gap = 0.98, stackX = k => (k - 2.5) * gap, top = 0.47, thick = 0.165
  mesh(fuse([[slab(6.3, 1.5, 0.5, 0.14, 0.05), 0, 0, 0, colours.orange], [slab(6.16, 1.4, 0.46, 0.38, 0.08, 6), 0, 0.09, 0, colours.cream], ...Array.from({ length: 6 }, (_, k) => [new T.CylinderGeometry(0.46, 0.46, 0.03, 48), stackX(k), 0.47, 0, '#17304f'])]), toys, end)
  mesh(fuse(Array.from({ length: 6 }, (_, k) => [ring(0.46, 0.022).rotateX(Math.PI / 2), stackX(k), 0.475, 0])), brass, end); ground(end, 7.9, 2.6)
  const marks = sign(2048, 128, (c, w, h, mine) => { c.textBaseline = 'middle'; c.textAlign = 'center'; for (let k = 0; k < 6; k++) { const x = (k + 0.5) * w / 6; if (k === mine) { c.fillStyle = colours.ink; c.beginPath(); c.roundRect(x - 158, 2, 316, h - 4, 62); c.fill() } text(c, `${k} right`, x, h * 0.54, 86, 250, k === mine ? '#ffffff' : colours.ink) } })
  small(new T.PlaneGeometry(gap * 5.7, gap * 5.7 / 16), printed(marks.texture), end, 0, 0.3, 0.705)
  const coinMesh = new T.InstancedMesh(coinShape(thick * 0.97, 0.4), gilt, 32); coinMesh.castShadow = coinMesh.receiveShadow = true; coinMesh.frustumCulled = false; end.add(coinMesh)
  const toss = random(4), coinList = []; [1, 5, 10, 10, 5, 1].forEach((n, k) => { for (let i = 0; i < n; i++) coinList.push({ k, i, x: (toss() - 0.5) * 0.045, z: (toss() - 0.5) * 0.045, spin: (toss() - 0.5) * 1.2, start: i * 0.085 + Math.abs(k - 2.5) * 0.05 + toss() * 0.03 }) })
  const gold = new T.Color('#ffffff'), mine = new T.Color('#ff7a2e')
  for (let i = 0; i < 32; i++) coinMesh.setColorAt(i, gold)
  // your score as a medal: it lands spinning on your pile and comes to rest facing you
  const you = new T.Group(), disc = new T.Group(), round2 = 0.5, medalArt = sign(512, 512, (c, w, h, score) => {
    c.fillStyle = colours.ink; c.fillRect(0, 0, w, h); c.strokeStyle = '#e9b44c'; c.lineWidth = 7; c.setLineDash([2, 17]); c.lineCap = 'round'; c.beginPath(); c.arc(w / 2, h / 2, w * 0.45, 0, 7); c.stroke(); c.setLineDash([])
    c.textAlign = 'center'; c.textBaseline = 'middle'; text(c, 'You', w / 2, h * 0.235, 104, w, '#ffc53d'); text(c, `${score}/5`, w / 2, h * 0.585, 262, w * 0.8, '#ffffff')
  }); end.add(you); you.add(disc); disc.position.y = round2 + 0.05
  mesh(fuse([[turned([[0, -0.05], [round2 - 0.055, -0.05], [round2 - 0.05, -0.075], [round2 - 0.015, -0.075], [round2, -0.055], [round2, 0.055], [round2 - 0.015, 0.075], [round2 - 0.05, 0.075], [round2 - 0.055, 0.05], [0, 0.05]], 72).rotateX(Math.PI / 2)]]), brass, disc)
  { const paint = enamel('#ffffff', { map: medalArt.texture }); signs.push(paint); paint.emissiveMap = medalArt.texture; paint.emissive.set('#ffffff'); paint.emissiveIntensity = 0; const front = new T.CircleGeometry(round2 - 0.05, 64); small(T.mergeGeometries([front.clone().translate(0, 0, 0.056), front.clone().rotateY(Math.PI).translate(0, 0, -0.056)]), paint, disc) }
  mesh(fuse([[slab(0.42, 0.24, 0.08, 0.09, 0.02)]]), brass, you)

  // ---- the payoff: a warm spotlight on the winner, and paper confetti behind it for a right guess
  const beam = new T.SpotLight('#ffe2b4', 0, 16, 0.42, 0.7, 1.2); group.add(beam, beam.target)
  const scraps = 130, toy = random(9), scrap = new T.PlaneGeometry(0.17, 0.105, 4, 1); { const p = scrap.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, (p.getX(i) / 0.085) ** 2 * 0.035); scrap.computeVertexNormals() }
  const confetti = new T.InstancedMesh(scrap, new T.MeshStandardMaterial({ roughness: 0.5, side: T.DoubleSide }), scraps), fly = Array.from({ length: scraps }, (_, i) => ({ s: i % 2 ? 1 : -1, out: toy(), up: 0.55 + toy() * 0.45, z: toy(), fall: 0.7 + toy() * 0.6, spin: 3 + toy() * 7, tilt: toy() * 6, size: 0.75 + toy() * 0.6 }))
  confetti.frustumCulled = false; confetti.visible = false; group.add(confetti); fly.forEach((_, i) => confetti.setColorAt(i, new T.Color(['#ff6a13', '#ffc53d', '#2f9e6e', '#7c8cf8', '#ffffff'][i % 5])))
  let glow = 0, sunBase = null

  // ---- state
  let score = 0, results = [], playing = 0, picked = null, clock = 0, told = true, finale = 0, finaleGoal = 0, finaleClock = 0, hover = null, tall = 1.88, youSize = [0, 0], frames = ['', '']
  const view = { ...wide, look: [...wide.look], swing: 0.7 }
  const isTight = () => { const b = api.stage.getBoundingClientRect(); return b.width < b.height * 1.15 }
  const heightsOf = (line, lo, hi, out) => { for (let i = 0; i <= inner; i++) { const p = i / inner * (line.length - 1), k = Math.min(line.length - 2, Math.floor(p)); out[i] = mix(low, low + tall, (mix(line[k], line[k + 1], p - k) - lo) / (hi - lo)) } return out }
  const label = (s, kind, names) => { const key = kind + (names ?? ''); if (s.shown !== key) { s.shown = key; s.words.paint(kind, names) } }
  /** After the answer the camera takes just the height that these two lines and the flag need. */
  function told2(tight, winner) {
    const base = tight ? toldNarrow : toldWide; if (!winner) return base
    const loser = stands[1 - winner.side], peak = Math.max(...loser.to), own = Math.max(...winner.to) + 0.12, flagTop = Math.max(winner.flagAt[1] + 0.56, own)
    const top = tight ? 3.36 + 1.3 + (winner.side ? peak + 0.1 : flagTop) : Math.max(1.4 + flagTop * 1.08, 1.62 + peak * 0.96), foot = -0.42
    return { ...base, tall: top - foot + 0.12, look: [0, (top + foot) / 2, 0] }
  }
  const corner = new T.Vector3()
  /** The page puts its real buttons exactly over the buttons of the scene, so that the keyboard works on the toy itself. */
  function frameButtons(box) {
    if (!api.camera) return
    for (const s of stands) {
      let l = 1e4, r = -1e4, t = 1e4, b = -1e4
      for (const x of [-1.76, 1.76]) for (const y of [panel.y - 0.48, panel.y + 0.48]) { corner.set(x, y, panel.z); s.root.localToWorld(corner).project(api.camera); const px = (corner.x + 1) / 2 * innerWidth - box.left, py = (1 - corner.y) / 2 * api.section.ownerDocument.getElementById('world').clientHeight - box.top; l = Math.min(l, px); r = Math.max(r, px); t = Math.min(t, py); b = Math.max(b, py) }
      const key = [l, t, r - l, b - t].map(n => Math.round(n / 2) * 2 + 'px').join(' ')
      if (key !== frames[s.side]) { frames[s.side] = key; key.split(' ').forEach((v, i) => api.section.style.setProperty(`--${s.letter.toLowerCase()}${'xywh'[i]}`, v)) }
    }
  }
  const api = {
    group, view, get hot() { return told || picked !== null ? [] : hot },
    over(hit) { for (const s of stands) s.over = hit?.action.side === s.side ? 1 : 0 },
    /** The mouse or the keyboard is on a real button of the page. */
    hover(side) { hover = side },
    press({ action }) { if (!told && picked === null) on.pick(action.side) },
    /** At night a warm lamp shines on the game. */
    night(on) { sunBase = null; if (api.sun) { if (on) { api.sun.intensity = 1.5; api.sun.color.set('#ffe3bf'); api.scene.environmentIntensity = 0.95 } } for (const m of signs) m.emissiveIntensity = on ? 0.5 : 0; gilt.envMapIntensity = brass.envMapIntensity = on ? 1.9 : 1 },
    /** A new round: both mountains fold down and new ones grow. */
    round(r, i) {
      const all = r.lines.flat(), lo = Math.min(...all), hi = Math.max(...all)
      playing = i; picked = null; told = false; finaleGoal = 0; tall = isTight() ? 1.46 : 1.88; stamp.paint(r.lines[0].length - 1)
      for (const s of stands) {
        s.from.set(s.heights); heightsOf(r.lines[s.side], lo, hi, s.to); s.zeroGoal = mix(low, low + tall, (0 - lo) / (hi - lo)); s.age = i || s.count ? -0.25 : -0.1; s.count++
        s.posts[1].visible = s.to[s.d < 0 ? inner : 0] < s.zeroGoal + 0.05 // where the wood carries the rail, no post is needed
        s.goal = 0; s.angle[0] = s.angle[0] % (Math.PI * 2); if (s.angle[0] > 0.5) s.goal = Math.PI * 2
        s.real = r.real === s.side; s.ideas = r.ideas.map(id => ({ rising: 'r', cheap: 'c', profitable: 'p', calm: 'q' })[id]); s.names = r.ideas.map(id => id[0].toUpperCase() + id.slice(1)); label(s, 'ask')
        // the flag stands at the end where it needs less height
        const most = side => { let m = 0; for (let k = 0; k <= inner; k++) if (xs[k] * side > -0.1) m = Math.max(m, s.to[k]); return m }, l = most(-1), q = most(1); s.flagAt = l < q ? [1, l] : [-1, q]; s.flagAt[1] = Math.max(s.flagAt[1], s.zeroGoal + 0.1) // the rail must not cross the name
        // the stamp goes where the wood is high enough
        s.best = [0, 0]; for (let x = -0.5; x <= 0.501; x += 0.05) { let m = 9; for (let k = 0; k <= inner; k++) if (Math.abs(xs[k] - x) < 0.76) m = Math.min(m, s.to[k]); m -= 0.09; if (Math.min(m, 0.78) > s.best[1] + 0.01) s.best = [x, Math.min(m, 1.1)] }
      }
    },
    /** The visitor chose. The page is told when the answer can be seen. */
    reveal(side, right, now, still) { picked = side; clock = still ? 9 : 0; stands[side].press[1] = 15; results[playing] = right; score = now; for (const s of stands) s.over = 0 },
    finish() { finaleGoal = 1; finaleClock = 0; marks.paint(score); medalArt.paint(score); for (let i = 0; i < 32; i++) coinMesh.setColorAt(i, coinList[i].k === score ? mine : gold); coinMesh.instanceColor.needsUpdate = true },
    reset() { score = 0; results = []; finaleGoal = 0 },
    busy: () => !told || confetti.visible || finale !== finaleGoal || stands.some(s => s.age < 2),
    update(dt, time, { still, real = dt }) {
      const box = api.stage.getBoundingClientRect(), tight = isTight()
      if (still) { dt = 0.016; finale = finaleGoal; finaleClock = 9 }
      finale = still ? finaleGoal : clamp(finale + Math.sign(finaleGoal - finale) * dt / 0.9); if (Math.abs(finale - finaleGoal) < 1e-4) finale = finaleGoal
      if (picked !== null) { clock += real; if (!told && clock > beat + landing) { told = true; on.told() } }
      const open = picked !== null && clock > beat + 0.3 && !finaleGoal, winner = stands.find(s => s.real); glow = still ? +open : ease(glow, +open, 3.6, dt)
      const f = smooth(finale), g = glow, asked = tight ? narrow : wide, shown2 = told2(tight, winner), last = tight ? finalNarrow : finalWide, blend = (a, b, c) => mix(mix(a, b, g), c, f)
      for (const k of ['tall', 'wide', 'yaw', 'pitch']) view[k] = blend(asked[k], shown2[k], last[k]); for (let i = 0; i < 3; i++) view.look[i] = blend(asked.look[i], shown2.look[i], last.look[i])
      const lift = tight && winner?.side === 1 ? 0.52 * g * (1 - f) : 0; view.tall += lift * 0.7; view.look[1] += lift / 2; rack.scale.y = 1 + lift / 3.3
      if (api.ground) api.ground.visible = !tight || f > 0.5 // on a phone the tower's long shadow would be cut off by the screen

      if (api.sun) { sunBase ??= api.sun.intensity; api.sun.intensity = sunBase * (1 - glow * 0.3) } beam.intensity = glow * 40
      if (winner) { const { x, y, z } = winner.root.position; beam.position.set(x * 0.6, y + 6.4, z + 5.6); beam.target.position.set(x, y + 1.3, z) }

      for (const s of stands) {
        const d = s.d, away = smooth(finale * 1.25) * 9.5, won = s.real ? g : 0, lost = s.real ? 0 : g
        if (tight) { s.root.position.set(d * away, s.side ? 0 : 3.36 + lift, won * 0.3 - lost * 0.35); s.root.rotation.y = 0; s.shade.visible = !!s.side }
        // the real one comes to the middle, the fake one steps back
        else { s.root.position.set(d * (mix(mix(2.2, 1.05, won), 3.05, lost) + away), 0, won * 0.35 - lost * 2.3); s.root.rotation.y = d * (0.05 - 0.02 * won - 0.24 * lost); s.shade.visible = true }
        s.root.visible = finale < 0.98; s.root.scale.setScalar(1 + (tight ? 0.02 : 0.06) * won)
        // hover: the plinth looks up at you and its button lights up
        const on = !told && picked === null && (s.over || hover === s.side) ? 1 : 0; s.lean = ease(s.lean, on, 12, dt); s.root.position.y += s.lean * 0.05; s.root.position.z += s.lean * 0.1
        s.press = spring(...s.press, 0, dt, 420, 20); const idle = !told && picked === null && !still ? Math.max(0, Math.sin(time * 1.9 + s.side * Math.PI)) ** 6 : 0
        const sunk = Math.max(clamp(s.press[0] * 0.42, -0.03, 0.17), picked === s.side && clock < beat + 0.3 ? 0.13 * smooth(clock * 14) : 0) - idle * 0.02 - s.lean * 0.03
        s.spill.material.opacity = s.lean; s.spill.visible = s.lean > 0.01; s.label.scale.setScalar(1 + s.lean * 0.07); s.label.position.x = 0.45 + s.lean * 0.08
        s.glowPaint.emissiveIntensity = Math.max(s.lean * 0.4, idle * 0.22, picked === s.side && !finaleGoal ? 0.35 : 0)
        // fooled: the button jumps off on its spring
        const t = clock - beat, fooled = picked === s.side && !s.real && t > 0.25 && !finaleGoal
        s.jump = still ? [+fooled, 0] : spring(...s.jump, +fooled, dt, fooled ? 95 : 160, fooled ? 4.6 : 20); const j = Math.max(0, s.jump[0])
        s.push.rotation.set(-0.95 * Math.min(1, j) + (still ? 0 : s.jump[1] * 0.02), still ? 0 : Math.sin(time * 9) * 0.05 * j * Math.exp(-Math.max(0, t - 1.2)), 0); s.knob.position.z = -sunk + j * 0.72; s.wire.visible = j > 0.03; s.wire.scale.z = Math.max(0.01, j * 0.72 + 0.02); s.knob.rotation.set(0.95 * 0.72 * Math.min(1, j), 0, still ? 0.1 * j : Math.sin(time * 7) * 0.12 * j)

        // grow
        s.age = still ? 9 : s.age + dt
        if (s.age < 2.2 || still) {
          for (let i = 0; i <= inner; i++) {
            const down = smooth(s.age / 0.3 + 0.8), k = clamp((s.age - 0.12 - i / inner * 0.55) / 0.55)
            s.heights[i] = k > 0 ? mix(0.12, s.to[i], backOut(k)) : mix(s.from[i], 0.12, down)
          }
          s.draw(s.heights)
        }
        s.zero = still ? [s.zeroGoal, 0] : spring(...s.zero, s.zeroGoal, dt, 90, 15); const h = Math.max(0.05, s.zero[0]); s.level.value = h; s.rail.position.y = h; for (const p of s.posts) p.scale.y = h

        // the answer
        const shown = picked !== null && t > 0
        if (shown && !s.real) s.goal = Math.PI * 3
        if (still) s.angle = [s.goal, 0]; else {
          s.angle = spring(...s.angle, s.goal, dt, 30, 8.8)
          if (picked !== null && !told && !shown) s.angle[0] += Math.sin(clock * 46) * 0.012
        }
        s.spin.rotation.y = s.angle[0] + d * (s.real ? 0.3 - 0.1 * g : mix(0.3, -0.36, g))
        const behind = Math.cos(s.angle[0]) < 0.2; s.stage.visible = behind; s.rail.visible = !(tight && behind); s.bare.value = behind ? 1 : 0
        if (picked !== null) { if (!s.real && t > 0.3) label(s, picked === s.side ? 'gotcha' : 'fake'); if (s.real && t > 0.45) label(s, 'real', s.names) }
        for (const b of s.props3) b.scale.y = clamp(s.heights[Math.round((b.position.x + half) / (half * 2) * inner)] * 0.86, 0.2, 1.35)
        const size = clamp(s.best[1] / 0.68, 0.86, 1.1); s.decal.scale.setScalar(size); s.decal.position.x = s.best[0]; s.decal.position.y = clamp(s.best[1] - 0.3 * size, 0.42 * size, 0.86)
        // the coins that made it: thrown up, and down again
        s.coins.visible = shown && !s.real && (still || t > 0.3) && !finaleGoal
        if (s.coins.visible) {
          const q = s.best[0] > 0.05 ? -1 : 1 // on the side without the stamp
          ;[[q * 1.02, 0.29, -0.36, 1.32, 0.1], [q * 0.34, 0.045, -0.56, 0, 0.5], [q * 0.43, 0.135, -0.53, Math.PI, 0.2], [-q * 1.12, 0.045, -0.5, 0, 0.9]].forEach(([x, y, z, tilt, face], i) => {
            const k = still ? 1 : clamp((t - 0.3 - i * 0.05) / (0.72 + i * 0.03)), air = Math.sin(Math.PI * k), hop = still ? 0 : Math.max(0, Math.sin((t - 1.05 - i * 0.08) * 16)) * 0.09 * Math.exp(-Math.max(0, t - 1.05) * 7) * (k === 1)
            const dance = i === 0 && picked === s.side && !still && k === 1 ? Math.exp(-Math.max(0, t - 3.6)) : 0 // the coin that fooled you is proud of it
            angles.set(-tilt - (1 - k) * (17 + i * 3), face, Math.sin(time * 7) * 0.32 * dance, 'YXZ')
            s.coins.setMatrixAt(i, matrix.compose(at.set(mix(x * 0.4, x, k), y + air * (1.5 + (i % 3) * 0.35) + hop + Math.abs(Math.sin(time * 7)) * 0.09 * dance, z), turn.setFromEuler(angles), grow.setScalar(clamp(k * 9, 0.01)))) })
          s.coins.instanceMatrix.needsUpdate = true
        }
        s.up = shown && s.real ? (still ? [1, 0] : t > 0.5 ? spring(...s.up, 1, dt, 150, 13) : s.up) : still ? [0, 0] : spring(...s.up, 0, dt, 200, 30)
        const u = clamp(s.up[0], 0, 1.3); s.flag.visible = u > 0.02
        if (s.flag.visible) {
          const dir = s.flagAt[0], height = (s.flagAt[1] + 0.5) * u
          s.flag.position.set(-dir * 1.34, 0, -deep - 0.08); s.pole.scale.y = Math.max(0.01, height); s.tip.position.y = height; s.sheet.position.set(dir * 0.68, height - 0.25, 0); s.sheet.scale.setScalar(Math.max(0.01, clamp(u * 1.6 - 0.6, 0, 1.1)))
          const q = s.cloth.attributes.position; for (let i = 0; i < q.count; i++) { const v = (s.flat[i * 3] * dir + 0.66) / 1.32; q.setZ(i, still ? 0 : Math.sin(v * 5 - time * 3.4) * 0.06 * v) } q.needsUpdate = true; s.cloth.computeVertexNormals()
        }
        const list = s.ideas ?? []
        for (const token of s.tokens) {
          const n = list.indexOf(token.id), k = s.real && shown && n >= 0 ? clamp((t - 0.5 - n * 0.1) / 0.45) : 0
          token.object.visible = k > 0; if (!k) continue
          const w = still ? 1 : smooth(k); token.object.position.set(mix(panel.button, list.length > 1 ? 0.45 + (n - (list.length - 1) / 2) * apart(list.length) : -0.2, w), panel.y + (list.length > 1 ? 0.1 : 0) + Math.sin(Math.PI * w) * 0.3, panel.z + 0.06 + Math.sin(Math.PI * w) * 0.5); token.object.rotation.set(Math.PI / 2 + (1 - w) * Math.PI * 2, 0, 0); token.object.scale.setScalar(clamp(w * 3, 0.01) * (list.length > 1 ? 0.92 : 1.12))
        }
        // right: a jump for joy
        if (s.real && picked === s.side && t > 0.7 && t < 1.7 && !still) s.root.position.y += Math.abs(Math.sin((t - 0.7) * Math.PI * 2)) * 0.2 * (1.7 - t)
      }
      if (!tight && !told && picked === null && !finaleGoal && finale === 0) frameButtons(box)
      rack.visible = tight && finale < 0.5; rack.position.x = -smooth(finale * 1.25) * 9.5

      // paper confetti from both sides, always behind the winner and never as high as the headline
      const burst = finaleGoal ? finaleClock - 2.2 : clock - beat - 0.55; confetti.visible = !still && burst > 0 && burst < 3.6 && (finaleGoal ? score > 3 : picked !== null && results[playing])
      if (confetti.visible && winner) {
        const base = finaleGoal ? { x: 0, y: 0, z: -0.9 } : winner.root.position, roof = tight && !finaleGoal ? 3.2 : 3.5, reach = tight ? 1.5 : 1.9
        fly.forEach((c, i) => {
          const rise = 1 - Math.exp(-burst * 2.6), y = base.y + 0.4 + roof * c.up * rise - Math.max(0, burst - 0.7) ** 1.5 * c.fall * 0.95
          confetti.setMatrixAt(i, matrix.compose(at.set(base.x + c.s * (reach + 0.3 - c.out * (reach + 0.2) * rise) + Math.sin(burst * 2.6 + c.tilt) * 0.12, Math.max(0.03, y), base.z - 0.75 - c.z * 0.8), turn.setFromEuler(angles.set(c.tilt + burst * c.spin, burst * c.spin * 0.6, c.tilt, 'XYZ')), grow.setScalar(c.size * clamp((3.6 - burst) * 2.5) * clamp(burst * 9))))
        }); confetti.instanceMatrix.needsUpdate = true
      }

      // the end: 32 coins fall into place, then your flag lands on your pile
      end.visible = finale > 0.02
      if (end.visible) {
        if (finaleGoal) finaleClock += dt
        const fatter = tight ? 1.85 : 1, rise = backOut(clamp((finale - 0.35) / 0.65)); end.scale.setScalar(rise || 0.001)
        coinList.forEach((c, i) => { const q = finaleClock - 0.75 - c.start, k = clamp(q / 0.42), y = top + 0.015 + (c.i + 0.5) * thick * fatter, h = 3.4 * (1 - k * k) + (q > 0.42 && q < 0.6 ? Math.sin((q - 0.42) / 0.18 * Math.PI) * 0.05 : 0); coinMesh.setMatrixAt(i, matrix.compose(at.set(stackX(c.k) + c.x, y + h, c.z), turn.setFromEuler(angles.set((1 - k) * 5, c.spin + Math.PI, (1 - k) * 2, 'XYZ')), grow.set(1, fatter, 1).multiplyScalar(q > 0 ? 1 : 0.0001))) })
        coinMesh.instanceMatrix.needsUpdate = true
        youSize = still ? [1, 0] : spring(...youSize, finaleClock > 2.1 ? 1 : 0, dt, 170, 13); you.visible = youSize[0] > 0.02
        const height = [1, 5, 10, 10, 5, 1][score]; you.position.set(stackX(score), top + 0.02 + height * thick * fatter, 0); you.position.y += still ? 0 : 1.4 * Math.max(0, 1 - (finaleClock - 2.1) / 0.32) ** 2; you.scale.setScalar(Math.max(0.01, youSize[0]) * (tight ? score === 2 || score === 3 ? 1.65 : 1.12 : 1.06)); disc.rotation.y = still ? 0 : 19 * Math.exp(-Math.max(0, finaleClock - 2.1) * 1.9) + Math.sin(time * 1.3) * 0.16
      } else youSize = [0, 0]
    }
  }
  return api
}
