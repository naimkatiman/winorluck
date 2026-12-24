// The contest table: Gemini and a plain trend rule, each with a counting frame. One bead per month, five years of twelve.
import { T, backOut, clamp, colours, ease, mix, random, shadows, sign, smooth, spring } from './kit.js'
import { marbleColours, paints, patch, turned, write } from './vault-kit.js'
import { side } from '../parts/vault-logic.js'

const years = 5, across = 12, gapX = 0.335, gapY = 0.43, bead = 0.158, low = 0.98 // height of the lowest rod
const wide = { look: [0.05, 2.42, 0], tall: 5.35, wide: 11.6, yaw: 0.13, pitch: 0.1 }, narrow = { look: [0, 4.4, 0], tall: 9.75, wide: 5.6, yaw: 0.16, pitch: 0.1 }

export async function duel({ locked, scores }) {
  const kit = paints(), { gloss, brass, shiny } = kit, group = new T.Group(), hot = [], tick = random(5)
  const paint = { cream: gloss('#fbf6ec'), orange: gloss('#ff5c08', { roughness: 0.28 }), navy: gloss('#12355a'), brass: brass(), steel: shiny('#e8eef4', { roughness: 0.15 }), blue: gloss('#7c8cf8') }
  const mesh = (geometry, material, parent, x = 0, y = 0, z = 0, cast = true) => { const m = new T.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m }
  const box = (w, h, d, r) => new T.RoundedBoxGeometry(w, h, d, 5, r), eyes = new T.MeshStandardMaterial({ color: '#ffe9c4', emissive: '#ffb14d', emissiveIntensity: 1.5 })
  const span = across * gapX, half = span / 2 + 0.32, high = low + (years - 1) * gapY + 0.42

  // ---- the players
  function robot() { // Gemini. A plain toy robot, no logo.
    const g = new T.Group(), head = new T.Group(); head.position.y = 0.82; g.add(head)
    mesh(turned([[0, 0], [0.36, 0], [0.42, 0.05], [0.42, 0.14], [0.36, 0.34], [0.3, 0.44], [0.12, 0.5], [0, 0.5]], 36), paint.orange, g); mesh(turned([[0.12, 0.46], [0.12, 0.62]], 20), paint.steel, g)
    mesh(new T.TorusGeometry(0.405, 0.03, 10, 40).rotateX(Math.PI / 2), paint.brass, g, 0, 0.13)
    mesh(box(1.0, 0.66, 0.66, 0.24), paint.cream, head); mesh(box(0.8, 0.42, 0.1, 0.05), paint.navy, head, 0, 0, 0.31)
    const look = [-1, 1].map(s => mesh(new T.SphereGeometry(0.075, 20, 14), eyes, head, s * 0.19, 0.01, 0.35, false))
    for (const s of [-1, 1]) { mesh(turned([[0, 0], [0.13, 0], [0.15, 0.03], [0.13, 0.1], [0, 0.11]], 24).rotateZ(-s * Math.PI / 2), paint.brass, head, s * 0.48); const arm = mesh(new T.CapsuleGeometry(0.075, 0.24, 6, 14), paint.cream, g, s * 0.5, 0.24, 0.05); arm.rotation.z = s * 0.45 }
    mesh(new T.CylinderGeometry(0.022, 0.022, 0.24, 12), paint.steel, head, 0, 0.44); mesh(new T.SphereGeometry(0.075, 20, 14), paint.orange, head, 0, 0.59)
    return { g, move(t, n) { head.rotation.y = Math.sin(t * 0.7) * 0.22; head.rotation.z = Math.sin(t * 1.1) * 0.03 + n * 0.3; const wink = t % 4.3 < 0.12 ? 0.1 : 1; for (const e of look) e.scale.y = wink } }
  }
  function vane() { // The plain rule: an arrow on a pole, turned by the wind.
    const g = new T.Group(), arrow = new T.Group(), s = new T.Shape(); g.add(arrow); arrow.position.y = 0.86
    mesh(turned([[0, 0], [0.36, 0], [0.42, 0.05], [0.42, 0.14], [0.34, 0.22], [0.12, 0.28], [0, 0.28]], 36), paint.blue, g); mesh(new T.TorusGeometry(0.405, 0.03, 10, 40).rotateX(Math.PI / 2), paint.brass, g, 0, 0.13)
    mesh(new T.CylinderGeometry(0.04, 0.05, 0.9, 16), paint.steel, g, 0, 0.6); mesh(new T.SphereGeometry(0.09, 20, 14), paint.brass, g, 0, 1.2)
    for (const [i, p] of [[-0.62, -0.1], [0.12, -0.1], [0.12, -0.27], [0.64, 0], [0.12, 0.27], [0.12, 0.1], [-0.62, 0.1], [-0.5, 0]].entries()) i ? s.lineTo(...p) : s.moveTo(...p)
    mesh(new T.ExtrudeGeometry(s, { depth: 0.09, bevelThickness: 0.05, bevelSize: 0.045, bevelSegments: 5 }).translate(0, 0, -0.045), paint.cream, arrow)
    return { g, move(t, n) { arrow.rotation.y = 0.35 + Math.sin(t * 0.55) * 0.3 + n * 3; arrow.rotation.z = 0.06 } }
  }

  // ---- a counting frame with a player on top
  const matrix = new T.Matrix4(), beadShape = turned(Array.from({ length: 13 }, (_, i) => { const a = (i / 12 - 0.5) * Math.PI * 0.97; return [Math.max(0.2, Math.cos(a)), Math.sin(a) * 0.74] }), 20).scale(bead, bead, bead).rotateZ(Math.PI / 2), hidden = new T.Color('#1d4c7c')
  const block = Math.floor(Math.max(0, locked - 1) / (years * across)) * years * across, some = scores.slice(block), shownCount = Math.min(years * across, locked - block), words = []
  const units = [['ai', 'Gemini 4 Hydrogen', robot], ['rule', 'Plain trend rule', vane]].map(([key, name, make], u) => {
    const root = new T.Group(), rods = new T.Group(); group.add(root); root.add(rods)
    mesh(box(half * 2 + 0.7, 0.42, 1.5, 0.16), paint.cream, root, 0, 0.33); mesh(box(half * 2 + 0.78, 0.16, 1.58, 0.07), u ? paint.blue : paint.orange, root, 0, 0.1); const shade = patch(half * 2 + 2.2, 3.1, 0.66); root.add(shade)
    for (const s of [-1, 1]) { mesh(box(0.2, high - 0.4, 0.34, 0.08), paint.navy, root, s * half, (high + 0.5) / 2 + 0.02); mesh(turned([[0, 0], [0.09, 0], [0.09, 0.05], [0.05, 0.08], [0, 0.085]], 20).rotateX(Math.PI / 2), paint.brass, root, s * half, high - 0.17, 0.16, false) }
    mesh(box(half * 2 + 0.42, 0.24, 0.62, 0.1), paint.cream, root, 0, high + 0.05); mesh(box(half * 2 + 0.2, 0.05, 0.64, 0.02), paint.brass, root, 0, high - 0.08)
    const rod = new T.InstancedMesh(new T.CylinderGeometry(0.03, 0.03, half * 2, 14).rotateZ(Math.PI / 2), paint.steel, years); for (let y = 0; y < years; y++) rod.setMatrixAt(y, matrix.makeTranslation(0, low + (years - 1 - y) * gapY, 0)); rod.castShadow = rod.receiveShadow = true; rods.add(rod)
    const beads = new T.InstancedMesh(beadShape, kit.keep(new T.MeshPhysicalMaterial({ roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.06 }), 0.7), shownCount); beads.castShadow = beads.receiveShadow = true; beads.frustumCulled = false; rods.add(beads)
    for (let i = 0; i < shownCount; i++) beads.setColorAt(i, some[i] ? marbleColours[side(some[i][key])] : hidden)
    const plate = sign(1024, 128, (c, w, h) => { c.textAlign = 'center'; c.textBaseline = 'middle'; write(c, name, w / 2, h * 0.54, 100, w - 20, colours.ink) }); plate.paint()
    const m = new T.MeshStandardMaterial({ map: plate.texture, emissive: '#ffffff', emissiveMap: plate.texture, emissiveIntensity: 0, transparent: true, roughness: 0.6, depthWrite: false }); words.push(m); mesh(new T.PlaneGeometry(2.72, 0.34), m, root, 0, 0.345, 0.756, false)
    const who = make(); who.g.position.y = high + 0.17; root.add(who.g)
    const pad = mesh(new T.BoxGeometry(half * 2 + 0.7, high + 1.6, 1.4), new T.MeshBasicMaterial({ visible: false }), root, 0, (high + 1.6) / 2, 0, false); pad.receiveShadow = false; pad.userData.action = { unit: u }; hot.push(pad)
    return { root, rods, beads, who, shade, hop: [0, 0], turn: [0, 0], jitter: Array.from({ length: shownCount }, () => tick() * 0.05) }
  })
  const rack = new T.Group(); group.add(rack); for (const s of [-1, 1]) mesh(new T.CylinderGeometry(0.06, 0.06, 4.4, 20), paint.brass, rack, s * (half - 0.1), 2.2, -1.25)

  let since = -1
  const view = { ...wide, look: [...wide.look], swing: 0.7 }
  const api = {
    group, hot, view,
    night(dark) { kit.night(dark); if (dark) { api.sun.intensity = 1.9; api.sun.color.set('#ffdcb0'); api.scene.environmentIntensity = 1.2 } else api.sun.color.set('#fff3df') },
    begin() { since = 0 },
    press({ action }) { const u = units[action.unit]; u.hop[1] = 3.4; u.turn[1] = 7 },
    busy: () => since >= 0 && since < 4,
    update(dt, time, { still }) {
      const b = api.stage.getBoundingClientRect(), tight = b.width < b.height * 1.25, base = tight ? narrow : wide
      for (const k of ['tall', 'wide', 'yaw', 'pitch']) view[k] = base[k]; for (let i = 0; i < 3; i++) view.look[i] = base.look[i]
      if (since >= 0) since += still ? 9 : dt
      rack.visible = tight
      units.forEach((u, n) => {
        if (tight) { u.root.position.set(0, n ? 0 : 4.35, n ? 0.35 : -1.25); u.root.rotation.y = 0; u.shade.visible = !!n } else { u.root.position.set(n ? 2.85 : -2.85, 0, 0); u.root.rotation.y = n ? -0.09 : 0.09; u.shade.visible = true }
        if (still) { u.hop = [0, 0]; u.turn = [0, 0] } else { u.hop = spring(...u.hop, 0, dt, 260, 11); u.turn = spring(...u.turn, 0, dt, 60, 5) }
        u.who.g.position.y = high + 0.17 + Math.max(0, u.hop[0]); u.who.move(still ? 0.6 : time + n * 2, u.turn[0]); u.rods.position.y = Math.min(0, u.hop[0]) * 0.1
        // Beads slide in from the right, month by month.
        for (let i = 0; i < shownCount; i++) { const goal = (i % across - (across - 1) / 2) * gapX, t = still ? 1 : clamp((since - 0.3 - i * 0.035 - u.jitter[i]) / 0.5), x = mix(half - 0.25, goal, backOut(t)); u.beads.setMatrixAt(i, t > 0 ? matrix.makeTranslation(x, low + (years - 1 - Math.floor(i / across)) * gapY, 0) : matrix.makeScale(0, 0, 0)) }
        u.beads.instanceMatrix.needsUpdate = true
      })
    }
  }
  return api
}
