// Skill or luck? Two paper mountains on turntables: one is a real strategy, the other is coin flips.
// Pick one: the fake spins round and shows a die, the real one raises its name flag. Five rounds, then 32 coins
// show what guessing would have scored.
import { T, backOut, clamp, colours, ease, enamel, metal, mix, model, pill, random, shadows, sign, smooth, spring } from './kit.js'

const points = 128, half = 1.62, low = 0.34, high = 1.88, thick = 0.07       // the mountain
const deck = 0.98, frontZ = 0.4, backZ = 0.16, rodZ = 0.76                    // plinth height, depth of the sheets
const hills = [{ z: 0.52, share: 0.66, span: 7, colour: '#a9d9f3' }, { z: 0.64, share: 0.36, span: 15, colour: '#3f8fc4' }] // softer copies of the line, in front
const beat = 0.42, landing = 0.95                                            // seconds: suspense, until the die lies still
const wide = { look: [0, 1.96, 0], tall: 4.25, wide: 9.5, yaw: 0, pitch: 0.17 }
const narrow = { look: [0, 3.55, 0], tall: 7.85, wide: 4.3, yaw: 0.1, pitch: 0.13 }
const finalWide = { look: [0, 1.55, 0], tall: 3.9, wide: 7.4, yaw: 0, pitch: 0.2 }
const finalNarrow = { look: [0, 3.2, 0], tall: 7.2, wide: 6.9, yaw: 0, pitch: 0.2 }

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

export async function guess(on) {
  const props = await model('tokens'), group = new T.Group(), hot = []
  const cream = enamel(colours.cream), navy = enamel('#17304f', { roughness: 0.36 }), orange = enamel(colours.orange, { roughness: 0.25 }), brass = metal('#ffa52c', { roughness: 0.26, metalness: 0.6, emissive: '#5a2c00', emissiveIntensity: 0.35 })
  const paper = colour => new T.MeshStandardMaterial({ color: colour, roughness: 0.75, flatShading: true, vertexColors: true, side: T.DoubleSide }), white = paper('#ffffff')
  const card = new T.MeshStandardMaterial({ color: '#d8ad75', roughness: 0.85, side: T.DoubleSide }), wood = new T.MeshStandardMaterial({ color: '#b98a52', roughness: 0.8 })
  const matrix = new T.Matrix4(), at = new T.Vector3(), turn = new T.Quaternion(), grow = new T.Vector3(), zAxis = new T.Vector3(0, 0, 1)
  const mesh = (geometry, material, parent, x = 0, y = 0, z = 0) => { const m = new T.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m }

  const small = (...a) => { const m = mesh(...a); m.castShadow = false; return m }

  const signs = [], lit = map => { const m = new T.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.7, side: T.DoubleSide }); signs.push(m); return m }

  // ---- shared shapes
  const plinthShape = slab(3.96, 2.0, 0.55, deck - 0.2, 0.09, 6), footShape = slab(4.1, 2.12, 0.6, 0.2, 0.05), rimShape = slab(3.72, 1.76, 0.5, 0.06, 0.02), trayShape = slab(3.62, 1.66, 0.45, 0.1, 0.035)
  const panelShape = slab(3.25, 0.63, 0.315, 0.05, 0.004, 1).rotateX(Math.PI / 2), trimShape = slab(3.35, 0.73, 0.365, 0.045, 0.02).rotateX(Math.PI / 2)
  const strip = new T.Shape(), e = 0.022, hw = 0.15, ht = thick / 2 // the crest's section: depth x thickness, soft edges
  strip.moveTo(-hw + e, -ht); strip.lineTo(hw - e, -ht); strip.quadraticCurveTo(hw, -ht, hw, -ht + e); strip.lineTo(hw, ht - e); strip.quadraticCurveTo(hw, ht, hw - e, ht)
  strip.lineTo(-hw + e, ht); strip.quadraticCurveTo(-hw, ht, -hw, ht - e); strip.lineTo(-hw, -ht + e); strip.quadraticCurveTo(-hw, -ht, -hw + e, -ht)
  const whole = new T.ExtrudeGeometry(strip, { depth: 1, bevelEnabled: false, curveSegments: 2 }).rotateY(Math.PI / 2), sides = whole.groups[1], bar = new T.BufferGeometry() // runs along +x, no end caps
  for (const k of ['position', 'normal']) bar.setAttribute(k, new T.BufferAttribute(whole.attributes[k].array.slice(sides.start * 3, (sides.start + sides.count) * 3), 3))
  const joint = turned([[0, -hw], [ht - e, -hw], [ht, -hw + e], [ht, hw - e], [ht - e, hw], [0, hw]], 9).rotateX(Math.PI / 2)

  // ---- a paper mountain: white with an orange crest, blue foothills in front, plain cardboard behind
  function sheet(parent, z0, z1, front, back) {
    const spots = new Float32Array(points * 4 * 3), normals = new Float32Array(points * 4 * 3), tones = new Float32Array(points * 4 * 3), face = [], rear = []
    for (let i = 0; i < points; i++) for (let k = 0; k < 4; k++) {
      const j = (i * 4 + k) * 3; spots[j] = mix(-half, half, i / (points - 1)); spots[j + 2] = k < 2 ? z0 : z1; normals[j + 2] = k < 2 ? 1 : -1; tones.set(k === 0 || k === 3 ? [0.56, 0.72, 0.84] : [1, 1, 1], j) // darker near the floor
      if (i < points - 1 && k < 3) { const a = i * 4 + k; (k === 2 && back ? rear : face).push(a, a + 4, a + 5, a, a + 5, a + 1) }
    }
    const last = (points - 1) * 4; face.push(0, 1, 2, 0, 2, 3, last, last + 2, last + 1, last, last + 3, last + 2)
    const place = new T.BufferAttribute(spots, 3).setUsage(T.DynamicDrawUsage), side = new T.BufferAttribute(normals, 3), tone = new T.BufferAttribute(tones, 3)
    const shape = list => { const g = new T.BufferGeometry(); g.setAttribute('position', place); g.setAttribute('normal', side); g.setAttribute('color', tone); g.setIndex(list); return g }
    mesh(shape(face), front, parent).frustumCulled = false; if (back) mesh(shape(rear), back, parent).frustumCulled = false
    return heights => { for (let i = 0; i < points; i++) spots[(i * 4 + 1) * 3 + 1] = spots[(i * 4 + 2) * 3 + 1] = heights[i]; place.needsUpdate = true }
  }
  const soft = (from, span, out) => { // below the line everywhere, and smoother
    const least = i => { let m = 9; for (let k = -span; k <= span; k++) m = Math.min(m, from[clamp(i + k, 0, points - 1)]); return m }
    const lows = Array.from({ length: points }, (_, i) => least(i))
    for (let i = 0; i < points; i++) { let sum = 0; for (let k = -span; k <= span; k++) sum += lows[clamp(i + k, 0, points - 1)]; out[i] = sum / (span * 2 + 1) }
    return out
  }
  function ridge(parent) {
    const main = sheet(parent, frontZ, backZ, white, card), foothills = hills.map(h => ({ ...h, draw: sheet(parent, h.z, h.z - 0.09, paper(h.colour)), y: new Float32Array(points) }))
    const bars = new T.InstancedMesh(bar, orange, points - 1), dots = new T.InstancedMesh(joint, orange, points)
    for (const m of [bars, dots]) { m.frustumCulled = false; m.castShadow = m.receiveShadow = true }
    parent.add(bars, dots)
    const mark = pill(1.02, 0.2, '#fff', '#8a5a10'); mark.paint('Same as market'); mark.mesh.renderOrder = 2; mark.mesh.position.set(-half + 0.62, 0, rodZ + 0.03)
    const rod = new T.Group(); parent.add(rod); rod.add(mark.mesh); small(new T.CylinderGeometry(0.018, 0.018, half * 2 + 0.2, 12).rotateZ(Math.PI / 2), brass, rod, 0, 0, rodZ)
    const posts = [-1, 1].map(s => { small(new T.SphereGeometry(0.042, 14, 10), brass, rod, s * (half + 0.1), 0, rodZ); return small(new T.CylinderGeometry(0.016, 0.016, 1, 10).translate(0, -0.5, 0), brass, rod, s * (half + 0.1), 0, rodZ) })
    const y = new Float32Array(points), under = new Float32Array(points), xs = Array.from({ length: points }, (_, i) => mix(-half, half, i / (points - 1))), z = frontZ - 0.1
    ;[on.from, on.to].forEach((year, i) => { const p = pill(0.5, 0.2, '#fff', colours.ink); p.paint(String(year)); p.mesh.renderOrder = 2; p.mesh.position.set((i ? 1 : -1) * (half - 0.2), 0.13, rodZ - 0.06); parent.add(p.mesh) })
    return {
      /** heights: one per point. */
      draw(heights) {
        for (let i = 0; i < points; i++) { y[i] = Math.max(0.05, heights[i]); under[i] = y[i] - ht * 0.6 }
        main(under)
        for (const h of foothills) { soft(y, h.span, h.y); for (let i = 0; i < points; i++) h.y[i] *= h.share; h.draw(h.y) }
        for (let i = 0; i < points; i++) {
          dots.setMatrixAt(i, matrix.makeScale(1, 1, 0.985).setPosition(xs[i], y[i], z))
          if (i < points - 1) { const dx = xs[i + 1] - xs[i], dy = y[i + 1] - y[i]; bars.setMatrixAt(i, matrix.compose(at.set(xs[i], y[i], z), turn.setFromAxisAngle(zAxis, Math.atan2(dy, dx)), grow.set(Math.hypot(dx, dy), 1, 1))) }
        }
        bars.instanceMatrix.needsUpdate = dots.instanceMatrix.needsUpdate = true
      },
      market(h) { rod.position.y = h; for (const p of posts) p.scale.y = h }
    }
  }

  // ---- the die
  function die() {
    const d = new T.Group(), inner = new T.Group(), s = 0.84; d.add(inner); mesh(new T.RoundedBoxGeometry(s, s, s, 5, 0.13), enamel('#ffffff', { roughness: 0.2 }), inner)
    const pip = new T.SphereGeometry(0.076, 18, 10).scale(1, 1, 0.28), o = 0.21, faces = [[[0, 0]], [[-o, -o], [o, o]], [[-o, -o], [0, 0], [o, o]], [[-o, -o], [o, o], [-o, o], [o, -o]], [[-o, -o], [o, o], [-o, o], [o, -o], [0, 0]], [[-o, -o], [o, o], [-o, o], [o, -o], [-o, 0], [o, 0]]]
    const pips = new T.InstancedMesh(pip, navy, 21), face = new T.Object3D(), spot = new T.Object3D(); face.add(spot); let n = 0
    // Opposite faces add up to seven, as on a real die.
    ;[[0, 0, 0], [0, Math.PI / 2, 0], [-Math.PI / 2, 0, 0], [Math.PI / 2, 0, 0], [0, -Math.PI / 2, 0], [0, Math.PI, 0]].forEach((r, i) => {
      face.rotation.set(...r); for (const [x, y] of faces[i]) { spot.position.set(x, y, s / 2 + 0.002); face.updateMatrixWorld(true); pips.setMatrixAt(n++, spot.matrixWorld) }
    })
    inner.add(pips); return d
  }

  // Soft dark halo where something heavy stands on the floor.
  const halo = sign(256, 128, (c, w, h) => { c.save(); c.scale(1, h / w); const g = c.createRadialGradient(w / 2, w / 2, w * 0.2, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(4,38,66,.62)'); g.addColorStop(0.55, 'rgba(4,38,66,.3)'); g.addColorStop(1, 'rgba(4,38,66,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); c.restore() }); halo.paint()
  const haloPaint = new T.MeshBasicMaterial({ map: halo.texture, transparent: true, depthWrite: false, toneMapped: false })
  const ground = (parent, w, d, z = 0) => { const m = small(new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), haloPaint, parent, 0, 0.006, z); m.receiveShadow = false; m.renderOrder = -1; return m }
  const rack = new T.Group(); group.add(rack)
  for (const s of [-1, 1]) { mesh(new T.CylinderGeometry(0.055, 0.055, 3.6, 20).translate(0, 1.8, 0), brass, rack, s * 1.78, 0, -1.1) }

  // ---- one plinth with its turntable
  const letterArt = letter => { const s = sign(256, 256, (c, w) => { c.fillStyle = colours.orange; c.fillRect(0, 0, w, w); c.textAlign = 'center'; c.textBaseline = 'middle'; text(c, letter, w / 2, w * 0.54, 190, w, '#ffffff') }); s.paint(); return s.texture }
  const stands = ['A', 'B'].map((letter, side) => {
    const root = new T.Group(), spin = new T.Group(); group.add(root); root.add(spin); spin.position.y = deck + 0.07
    mesh(footShape, orange, root); mesh(plinthShape, cream, root, 0, 0.16); small(rimShape, brass, root, 0, deck - 0.07)
    mesh(new T.CylinderGeometry(0.5, 0.5, 0.1, 40), brass, root, 0, deck + 0.02)
    mesh(trayShape, navy, spin); const shade = ground(root, 5.3, 3.2)
    const hill = new T.Group(); hill.position.y = 0.09; spin.add(hill); const land = ridge(hill)
    // the press button, on a panel like the machine's
    const z = 0.985, y = 0.56
    small(trimShape, brass, root, 0, y, z); small(panelShape, navy, root, 0, y, z + 0.005)
    small(new T.CylinderGeometry(0.345, 0.345, 0.08, 40).rotateX(Math.PI / 2), navy, root, 0, y, z + 0.01); small(ring(0.345, 0.03), brass, root, 0, y, z + 0.03)
    const push = new T.Group(); push.position.set(0, y, z); root.add(push)
    const top = turned([[0.29, 0], [0.29, 0.07], [0.275, 0.118], [0.235, 0.15], [0.16, 0.166], [0, 0.17]], 48).rotateX(Math.PI / 2), uv = top.attributes.uv, p = top.attributes.position
    for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 0.62 + 0.5, p.getY(i) / 0.62 + 0.5)
    mesh(top, new T.MeshPhysicalMaterial({ map: letterArt(letter), roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.1 }), push)
    // behind the scenery: only shown once the turntable has turned
    const stage = new T.Group(); hill.add(stage); stage.visible = false
    const props3 = [-1, 1].map(s => { const b = new T.Group(); b.position.set(s * 1.12, 0, backZ); stage.add(b); const slope = Math.hypot(0.5, 0.9); const a = mesh(new T.BoxGeometry(0.07, slope, 0.05), wood, b, 0, 0.45, -0.25); a.rotation.x = Math.atan2(0.5, 0.9); mesh(new T.BoxGeometry(0.07, 0.05, 0.56), wood, b, 0, 0.03, -0.27); return b })
    const cube = die(); cube.position.set(0, 0.42, -0.3); hill.add(cube); cube.visible = false
    // the name flag
    const flag = new T.Group(), art = sign(1024, 384, (c, w, h, names, note) => {
      c.fillStyle = colours.ink; c.fillRect(0, 0, w, h); c.fillStyle = colours.orange; c.fillRect(0, h - 26, w, 26); c.textAlign = 'center'; c.textBaseline = 'middle'
      const rows = [['The real strategy', '#ff9a57', 0.62], ...names.map(words => [words, '#ffffff', 1]), ...(note ? [[note, '#ffd9bd', 0.72]] : [])], room = h - 60, all = rows.reduce((a, r) => a + r[2], 0)
      let y = 18; for (const [words, colour, share] of rows) { const tall = room * share / all; text(c, words, w / 2, y + tall * 0.54, Math.min(190, tall * 0.86), w - 90, colour); y += tall }
    })
    hill.add(flag); flag.visible = false
    const pole = mesh(new T.CylinderGeometry(0.03, 0.03, 1, 16).translate(0, 0.5, 0), brass, flag), knob = mesh(new T.SphereGeometry(0.065, 20, 14), brass, flag)
    const cloth = new T.PlaneGeometry(2.1, 0.79, 24, 1), flat = cloth.attributes.position.array.slice(), sheet = mesh(cloth, lit(art.texture), flag)
    const tokens = ['r', 'c', 'p', 'q'].map(id => { const t = new T.Group(); t.add(shadows(props.getObjectByName(`Token_${id}`).clone(), false)); t.children[0].position.set(0, 0, 0); t.children[0].rotation.set(0, 0, 0); t.rotation.x = Math.PI / 2; t.visible = false; root.add(t); return { id, object: t } })
    const pad = mesh(new T.BoxGeometry(4.1, 3.4, 2.1), new T.MeshBasicMaterial({ visible: false }), root, 0, 1.7); pad.castShadow = pad.receiveShadow = false; pad.userData.action = { side }; hot.push(pad)
    return { side, shade, root, spin, hill, land, push, stage, props3, cube, flag, pole, knob, sheet, cloth, flat, art, tokens, from: new Float32Array(points).fill(0.12), to: new Float32Array(points).fill(0.12), heights: new Float32Array(points), age: 9, angle: [0, 0], goal: 0, press: [0, 0], lean: 0, over: 0, die: -1, up: [0, 0], real: false, right: false, peak: 0, zero: [0.3, 0], zeroGoal: 0.3, hop: 9, count: 0, tone: random(side + 3) }
  })

  // ---- the counter: a drum with six faces, 0 to 5, and a lamp for each round
  const counter = new T.Group(); group.add(counter)
  mesh(turned([[0, 0], [0.5, 0], [0.54, 0.04], [0.54, 0.1], [0.48, 0.15], [0.2, 0.2], [0.13, 0.3], [0.12, 1.4], [0.2, 1.52], [0, 1.52]], 48), cream, counter)
  ground(counter, 1.7, 1.7)
  mesh(ring(0.2, 0.03).rotateX(Math.PI / 2), brass, counter, 0, 0.2); mesh(ring(0.17, 0.035).rotateX(Math.PI / 2), brass, counter, 0, 1.38)
  const arch = (w, h, b) => { const s = new T.Shape(), x = w / 2 - b, r = 0.16; s.moveTo(-x + r, b); s.lineTo(x - r, b); s.absarc(x - r, b + r, r, -Math.PI / 2, 0); s.lineTo(x, h - w / 2); s.absarc(0, h - w / 2, x, 0, Math.PI); s.lineTo(-x, b + r); s.absarc(-x + r, b + r, r, Math.PI, Math.PI * 1.5); return s }
  const head = new T.Group(); head.position.y = 1.42; counter.add(head)
  mesh(new T.ExtrudeGeometry(arch(1.5, 1.78, 0.07), { depth: 0.42, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 6, curveSegments: 32 }), cream, head, 0, 0, -0.28)
  mesh(new T.ExtrudeGeometry(arch(1.3, 1.6, 0.02), { depth: 0.02, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 3, curveSegments: 32 }), navy, head, 0, 0.09, 0.2)
  const digits = sign(256, 1536, (c, w, h) => { c.fillStyle = '#fdfbf5'; c.fillRect(0, 0, w, h); c.textAlign = 'center'; c.textBaseline = 'middle'; for (let i = 0; i < 6; i++) { text(c, String(i), w / 2, (i + 0.5) * h / 6 + 10, 236, w, colours.ink); c.fillStyle = 'rgba(16,34,58,.16)'; c.fillRect(0, i * h / 6 - 2, w, 4) } }); digits.paint()
  const radius = 0.47, drumShape = new T.CylinderGeometry(radius, radius, 0.58, 72, 1, true); { const uv = drumShape.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), 1 - uv.getX(i)) } drumShape.rotateZ(-Math.PI / 2)
  const drum = mesh(drumShape, enamel('#ffffff', { map: digits.texture, roughness: 0.35 }), head, 0, 0.68, -0.12)
  const frame = new T.Shape(), hole = new T.Shape(), box = (s, x, y) => { s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.lineTo(-x, -y) }
  box(frame, 0.36, 0.34); box(hole, 0.27, 0.235); frame.holes.push(hole)
  mesh(new T.ExtrudeGeometry(frame, { depth: 0.14, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 4 }), brass, head, 0, 0.68, 0.235)
  const of = sign(512, 160, (c, w, h) => { c.textAlign = 'center'; c.textBaseline = 'middle'; text(c, 'of 5', w / 2, h / 2, 128, w, '#ffffff') }); of.paint()
  const label = mesh(new T.PlaneGeometry(0.64, 0.2), new T.MeshBasicMaterial({ map: of.texture, transparent: true, toneMapped: false }), head, 0, 0.2, 0.245); label.castShadow = false
  const lamps = Array.from({ length: 5 }, (_, i) => { const a = Math.PI * (0.87 - i * 0.185), x = Math.cos(a) * 0.5, y2 = 1.03 + Math.sin(a) * 0.5; small(ring(0.075, 0.018, 24), brass, head, x, y2, 0.24); return small(new T.SphereGeometry(0.07, 20, 14).scale(1, 1, 0.7), new T.MeshStandardMaterial({ color: '#fff1d6', emissive: '#ff9b3e', emissiveIntensity: 0, roughness: 0.25 }), head, x, y2, 0.245) })

  // ---- the end: the 32 ways five coins can fall
  const end = new T.Group(); group.add(end); end.visible = false
  const stack = k => (k - 2.5) * 1.06, top = 0.42
  mesh(slab(6.9, 1.5, 0.5, 0.36, 0.07, 5), cream, end, 0, 0.06, 0.55); mesh(slab(7.0, 1.6, 0.55, 0.12, 0.04), orange, end, 0, 0, 0.55); mesh(slab(6.55, 1.15, 0.4, 0.05, 0.02), navy, end, 0, 0.38, 0.55)
  ground(end, 8.6, 2.7, 0.55)
  Array.from({ length: 6 }, (_, k) => { const s = sign(128, 128, (c, w) => { c.textAlign = 'center'; c.textBaseline = 'middle'; text(c, String(k), w / 2, w * 0.54, 116, w, colours.ink) }); s.paint(); const m = mesh(new T.PlaneGeometry(0.27, 0.27), new T.MeshBasicMaterial({ map: s.texture, transparent: true, toneMapped: false }), end, stack(k), 0.235, 1.305); m.castShadow = false; return m })
  const coinShape = turned([[0, 0.012], [0.3, 0.012], [0.32, 0], [0.38, 0], [0.4, 0.018], [0.4, 0.092], [0.38, 0.11], [0.32, 0.11], [0.3, 0.098], [0, 0.098]], 32)
  const coinMesh = new T.InstancedMesh(coinShape, metal('#ffffff', { roughness: 0.2, metalness: 0.78, emissive: '#5a2c00', emissiveIntensity: 0.3 }), 32); coinMesh.castShadow = coinMesh.receiveShadow = true; coinMesh.frustumCulled = false; end.add(coinMesh)
  const toss = random(4), coinList = []; [1, 5, 10, 10, 5, 1].forEach((n, k) => { for (let i = 0; i < n; i++) coinList.push({ k, i, x: (toss() - 0.5) * 0.05, z: (toss() - 0.5) * 0.05, spin: toss() * 6, start: i * 0.085 + Math.abs(k - 2.5) * 0.05 + toss() * 0.03 }) })
  const gold = new T.Color('#ffa21f'), mine = new T.Color(colours.orange)
  for (let i = 0; i < 32; i++) coinMesh.setColorAt(i, gold)
  const you = new T.Group(), youArt = sign(512, 224, (c, w, h) => { c.fillStyle = colours.ink; c.fillRect(0, 0, w, h); c.textAlign = 'center'; c.textBaseline = 'middle'; text(c, 'You', w / 2, h * 0.54, 160, w - 40, '#ffffff') }); youArt.paint(); end.add(you)
  mesh(new T.CylinderGeometry(0.024, 0.024, 0.95, 14).translate(0, 0.475, 0), brass, you); mesh(new T.SphereGeometry(0.052, 18, 12), brass, you, 0, 0.96); const youCloth = mesh(new T.PlaneGeometry(0.78, 0.34), lit(youArt.texture), you, 0.41, 0.76)

  // ---- the payoff: a warm spotlight on the winner, and paper confetti for a right guess
  const beam = new T.SpotLight('#ffe2b4', 0, 16, 0.42, 0.7, 1.2); group.add(beam, beam.target)
  const scraps = 170, toy = random(9), confetti = new T.InstancedMesh(new T.PlaneGeometry(0.12, 0.075), new T.MeshStandardMaterial({ roughness: 0.6, side: T.DoubleSide }), scraps), fly = Array.from({ length: scraps }, () => ({ a: toy() * Math.PI * 2, out: 0.4 + toy() * 2.7, up: 5 + toy() * 4.6, drag: 0.8 + toy() * 0.7, spin: 3 + toy() * 9, tilt: toy() * 6, x: (toy() - 0.5) * 2.4 }))
  confetti.frustumCulled = false; confetti.visible = false; group.add(confetti); fly.forEach((_, i) => confetti.setColorAt(i, new T.Color(['#ff6a13', '#ffc53d', '#2f9e6e', '#7c8cf8', '#ffffff'][i % 5])))
  let glow = 0, sunBase = null, offset = ''

  // ---- state
  let score = 0, drumTurn = [0, 0], results = [], playing = 0, picked = null, clock = 0, told = true, finale = 0, finaleGoal = 0, finaleClock = 0, blink = 0, youSize = [0, 0]
  const view = { ...wide, look: [...wide.look], swing: 0.7 }

  const heightsOf = (line, lo, hi, out) => { for (let i = 0; i < points; i++) out[i] = mix(low, low + high, (line[Math.min(line.length - 1, Math.round(i / (points - 1) * (line.length - 1)))] - lo) / (hi - lo)); return out }
  const api = {
    group, view, get hot() { return told || picked !== null ? [] : hot },
    over(hit) { for (const s of stands) s.over = told ? 0 : hit?.action.side === s.side ? 1 : 0 },
    press({ action }) { if (!told && picked === null) on.pick(action.side) },
    /** At night a warm lamp shines on the game. */
    night(on) { sunBase = null; if (on) { api.sun.intensity = 2.3; api.sun.color.set('#ffe3bf'); api.scene.environmentIntensity = 1.5 } else api.sun.color.set('#fff3df'); for (const m of signs) m.emissiveIntensity = on ? 0.5 : 0 },
    /** A new round: both mountains fold down and new ones grow. */
    round(r, i, name, note) {
      const all = r.lines.flat(), lo = Math.min(...all), hi = Math.max(...all)
      playing = i; picked = null; told = false; finaleGoal = 0
      for (const s of stands) {
        s.from.set(s.heights); heightsOf(r.lines[s.side], lo, hi, s.to); s.zeroGoal = mix(low, low + high, (0 - lo) / (hi - lo)); s.cube.children[0].rotation.set(Math.floor(s.tone() * 4) * Math.PI / 2, 0, Math.floor(s.tone() * 4) * Math.PI / 2); s.age = i || s.count ? -0.25 : -0.1; s.count++
        s.goal = 0; s.angle[0] = s.angle[0] % (Math.PI * 2); if (s.angle[0] > 0.5) s.goal = Math.PI * 2
        s.real = r.real === s.side; s.die = -1; s.peak = s.to.indexOf(Math.max(...s.to)); s.name = name; s.note = note; s.ideas = r.ideas.map(id => ({ rising: 'r', cheap: 'c', profitable: 'p', calm: 'q' })[id])
      }
    },
    /** The visitor chose. The page is told when the answer can be seen. */
    reveal(side, right, now, still) {
      picked = side; clock = still ? 9 : 0; stands[side].press[1] = 14; results[playing] = right; score = now
      for (const s of stands) { s.over = 0; s.right = right; if (s.real) s.art.paint(s.name, s.note) }
    },
    finish() { finaleGoal = 1; finaleClock = 0; for (let i = 0; i < 32; i++) coinMesh.setColorAt(i, coinList[i].k === score ? mine : gold); coinMesh.instanceColor.needsUpdate = true },
    reset() { score = 0; results = []; finaleGoal = 0 },
    busy: () => !told || confetti.visible || finale !== finaleGoal || stands.some(s => s.age < 2),
    update(dt, time, { still }) {
      const box = api.stage.getBoundingClientRect(), tight = box.width < box.height * 1.15
      if (still) { dt = 0.016; finale = finaleGoal; finaleClock = 9 }
      finale = still ? finaleGoal : clamp(finale + Math.sign(finaleGoal - finale) * dt / 0.9); if (Math.abs(finale - finaleGoal) < 1e-4) finale = finaleGoal
      const f = smooth(finale), base = tight ? narrow : wide, last = tight ? finalNarrow : finalWide
      for (const k of ['tall', 'wide', 'yaw', 'pitch']) view[k] = mix(base[k], last[k], f); for (let i = 0; i < 3; i++) view.look[i] = mix(base.look[i], last.look[i], f)
      if (picked !== null) { clock += dt; if (!told && clock > beat + landing) { told = true; on.told() } }

      const told2 = picked !== null && clock > beat + 0.45 && !finaleGoal, winner = stands.find(s => s.real)
      glow = still ? +told2 : ease(glow, +told2, 5, dt); sunBase ??= api.sun.intensity; api.sun.intensity = sunBase * (1 - glow * 0.36); beam.intensity = glow * 46
      if (winner) { const { x, y, z } = winner.root.position; beam.position.set(x * 0.6, y + 6.4, z + 5.6); beam.target.position.set(x, y + 1.3, z) }
      const burst = clock - beat - 0.62; confetti.visible = picked !== null && results[playing] && burst > 0 && burst < 3.4 && !still && !finaleGoal
      if (confetti.visible && winner) fly.forEach((c, i) => {
        const fade = (1 - Math.exp(-burst * 1.6)) / 1.6, y = winner.root.position.y + 1.5 + c.up * fade - c.drag * burst * burst * 0.62
        confetti.setMatrixAt(i, matrix.compose(at.set(winner.root.position.x + c.x + Math.cos(c.a) * c.out * fade * 2 + Math.sin(burst * 3 + c.tilt) * 0.09, Math.max(0.02, y), winner.root.position.z + 0.7 + Math.sin(c.a) * c.out * fade), turn.setFromEuler(new T.Euler(c.tilt + burst * c.spin, burst * c.spin * 0.6, c.tilt)), grow.setScalar(clamp((3.4 - burst) * 2.5)))); confetti.instanceMatrix.needsUpdate = true
      })
      const spread = tight || !box.width ? '' : `${Math.round(Math.min(box.height / view.tall, box.width / view.wide) * 2.78 * 2)}px`; if (spread !== offset) { offset = spread; api.section.style.setProperty('--spread', spread || '0px') }

      for (const s of stands) {
        const d = s.side ? 1 : -1, out = smooth(finale * 1.25) * 9.5
        if (tight) { s.root.position.set(d * out, s.side ? 0 : 3.55, s.side ? 0.4 : -1.1); s.root.rotation.y = 0; s.shade.visible = !!s.side } else { s.root.position.set(d * (2.78 + out), 0, 0); s.root.rotation.y = -d * 0.13; s.shade.visible = true }
        s.root.visible = finale < 0.98
        // the real one steps forward, the fake one steps back
        const step = s.real ? glow : -glow; s.root.position.z += step * (tight ? 0.35 : 0.42); s.root.scale.setScalar(1 + step * 0.03); if (!tight) s.root.position.x += Math.max(0, step) * d * 0.1
        // hover: the plinth looks up at you
        s.lean = ease(s.lean, s.over, 12, dt); s.root.position.y += s.lean * 0.07; s.root.position.z += s.lean * 0.12
        s.press = spring(...s.press, 0, dt, 420, 20); s.push.position.z = 0.985 - clamp(s.press[0] * 0.3, -0.02, 0.1)

        // grow
        s.age = still ? 9 : s.age + dt
        if (s.age < 2.2 || still) {
          for (let i = 0; i < points; i++) {
            const down = smooth(s.age / 0.3 + 0.8), t = clamp((s.age - 0.12 - i / points * 0.55) / 0.55)
            s.heights[i] = t > 0 ? mix(0.12, s.to[i], backOut(t)) : mix(s.from[i], 0.12, down)
          }
          s.land.draw(s.heights)
        }
        s.zero = still ? [s.zeroGoal, 0] : spring(...s.zero, s.zeroGoal, dt, 90, 15); s.land.market(Math.max(0.05, s.zero[0]))

        // the answer
        const t = clock - beat, shown = picked !== null && t > 0
        if (shown && !s.real) s.goal = Math.PI * 3
        if (still) s.angle = [s.goal, 0]; else {
          s.angle = spring(...s.angle, s.goal, dt, 34, 9.4)
          if (picked !== null && !told && !shown) s.angle[0] += Math.sin(clock * 46) * 0.012
        }
        s.spin.rotation.y = s.angle[0]
        const behind = Math.cos(s.angle[0]) < 0.2; s.stage.visible = behind
        for (const b of s.props3) b.scale.y = clamp(s.heights[Math.round((b.position.x + half) / (half * 2) * (points - 1))] / 1.05, 0.2, 1.2)
        const fall = still ? 9 : t - 0.42
        s.cube.visible = shown && !s.real && fall > 0
        if (s.cube.visible) {
          const a = 0.34, h = fall < a ? 2.4 * (1 - (fall / a) ** 2) : fall < a + 0.3 ? 0.34 * 4 * ((fall - a) / 0.3) * (1 - (fall - a) / 0.3) : fall < a + 0.46 ? 0.09 * 4 * ((fall - a - 0.3) / 0.16) * (1 - (fall - a - 0.3) / 0.16) : 0
          const left = 1 - smooth(fall / 0.8); s.cube.position.y = 0.42 + h + Math.sin(Math.PI * clamp((fall - a) / 0.3)) * 0.05
          s.cube.rotation.set(left * 7.2, Math.PI - 0.42 + left * 2.4, left * 3.1); s.cube.scale.setScalar(clamp(fall / 0.08, 0.01))
        }
        s.up = shown && s.real ? (still ? [1, 0] : t > 0.5 ? spring(...s.up, 1, dt, 150, 13) : s.up) : still ? [0, 0] : spring(...s.up, 0, dt, 200, 30)
        const u = clamp(s.up[0], 0, 1.3); s.flag.visible = u > 0.02
        if (s.flag.visible) {
          const x = mix(-half, half, s.peak / (points - 1)), dir = x > 0 ? -1 : 1, flagSize = tight ? 0.84 : 1, tall = (s.to[s.peak] + 0.1 + 0.8 * flagSize) * u
          s.flag.position.set(clamp(x, -1.5, 1.5), 0, backZ - 0.06); s.pole.scale.y = Math.max(0.01, tall); s.knob.position.y = tall; s.sheet.position.set(dir * 1.07 * flagSize, tall - 0.44 * flagSize, 0); s.sheet.scale.setScalar(Math.max(0.01, clamp(u * 1.6 - 0.6, 0, 1.1)) * flagSize)
          const q = s.cloth.attributes.position; for (let i = 0; i < q.count; i++) { const v = (s.flat[i * 3] * dir + 1.05) / 2.1; q.setZ(i, still ? 0 : Math.sin(v * 5.5 - time * 3.4) * 0.075 * v); } q.needsUpdate = true; s.cloth.computeVertexNormals()
        }
        const list = s.ideas ?? []
        for (const token of s.tokens) {
          const n = list.indexOf(token.id), k = s.real && shown && n >= 0 ? clamp((t - 0.6 - n * 0.09) / 0.4) : 0, slots = { 1: [0.66], 2: [-0.66, 0.66], 3: [-1.24, -0.66, 0.66], 4: [-1.24, -0.66, 0.66, 1.24] }[list.length]
          token.object.visible = k > 0; if (!k) continue
          const w = still ? 1 : smooth(k); token.object.position.set(mix(0, slots[n], w), 0.56 + Math.sin(Math.PI * w) * 0.35, 1.03 + Math.sin(Math.PI * w) * 0.5); token.object.rotation.set(Math.PI / 2 + (1 - w) * Math.PI * 2, 0, 0); token.object.scale.setScalar(clamp(w * 3) * 0.96)
        }
        // right: a jump. wrong: a slow shake of the head.
        if (picked === s.side && t > 0.7 && t < 1.7 && !still) { if (s.right) s.root.position.y += Math.abs(Math.sin((t - 0.7) * Math.PI * 2)) * 0.22 * (1.7 - t); else s.root.rotation.y += Math.sin((t - 0.7) * 17) * 0.06 * (1.7 - t) }
      }

      // counter
      const arrive = picked === null || clock > beat + 0.75
      drumTurn = still ? [score, 0] : spring(...drumTurn, arrive ? score : Math.floor(drumTurn[0] + 0.5), dt, 130, 12); drum.rotation.x = -(drumTurn[0] + 0.5) * Math.PI / 3
rack.visible = tight && finale < 0.5; rack.position.x = -smooth(finale * 1.25) * 9.5
      counter.position.z = tight ? -1.7 : mix(-0.75, -1, f); counter.visible = !tight || f > 0.05; counter.scale.setScalar(tight ? Math.max(0.01, backOut(clamp(f * 1.4 - 0.3)) * 2.05) : 1) // on a phone the page counts until the end
      blink += dt
      lamps.forEach((lamp, i) => { const known = results[i] !== undefined && (i !== playing || arrive); lamp.material.emissiveIntensity = ease(lamp.material.emissiveIntensity, known ? (results[i] ? 2.6 : 0) : i === playing && !finaleGoal ? 0.5 + 0.45 * Math.sin(blink * 4) : 0, 10, still ? 1 : dt); lamp.material.color.set(known && !results[i] ? '#50637c' : '#fff1d6') })

      // coins
      end.visible = finale > 0.02
      if (end.visible) {
        if (finaleGoal) finaleClock += dt
        const rise = backOut(clamp((finale - 0.35) / 0.65)); end.scale.set(rise || 0.001, rise || 0.001, rise || 0.001)
        coinList.forEach((c, i) => { const q = finaleClock - 0.75 - c.start, g = clamp(q / 0.42), y = top + c.i * 0.112, h = 3.4 * (1 - g * g) + (q > 0.42 && q < 0.6 ? Math.sin((q - 0.42) / 0.18 * Math.PI) * 0.05 : 0); coinMesh.setMatrixAt(i, matrix.compose(at.set(stack(c.k) + c.x, y + h, 0.55 + c.z), turn.setFromEuler(new T.Euler((1 - g) * 5, c.spin, (1 - g) * 2)), grow.setScalar(q > 0 ? 1 : 0.0001))) })
        coinMesh.instanceMatrix.needsUpdate = true
        youSize = still ? [1, 0] : spring(...youSize, finaleClock > 2.1 ? 1 : 0, dt, 170, 13); you.visible = youSize[0] > 0.02
        const height = [1, 5, 10, 10, 5, 1][score]; you.position.set(stack(score) + (score > 2 ? 0.16 : -0.16), top + height * 0.112, 0.55); you.scale.setScalar(Math.max(0.01, youSize[0])); youCloth.position.x = score > 2 ? 0.41 : -0.41; you.rotation.y = Math.sin(time * 1.6) * 0.14
      } else youSize = [0, 0]
    }
  }
  return api
}
