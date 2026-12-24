// The paper ticket: printed line by line from the tray, held by the slot until somebody pulls it off.
import { T, clamp, ease, metal, mix, pill, smooth, spring } from './kit.js'
import { sound } from './sound.js'

const wide = 1.24, tall = wide * 1360 / 1060, across = 14, along = 44
const slot = { x: -0.02, y: 0.2, z: 1.27 }, shown = 1.02, lines = 15, lineTime = 0.088, first = 0.55
const nearPlane = new T.Plane(new T.Vector3(0, 0, 1), -2.2)

export function ticketOf() {
  const group = new T.Group(), sheet = new T.PlaneGeometry(wide, tall, across, along), at = sheet.attributes.position, uv = sheet.attributes.uv
  // Both sides start with an empty picture: adding one later would stop everything while the graphics chip prepares.
  const empty = new T.CanvasTexture(Object.assign(document.createElement('canvas'), { width: 4, height: 4 })); empty.colorSpace = T.SRGBColorSpace
  const front = new T.MeshStandardMaterial({ map: empty, emissiveMap: empty, color: '#f1e9da', roughness: 0.82, alphaTest: 0.5, envMapIntensity: 0.6 })
  const dark = matchMedia('(prefers-color-scheme: dark)'), glow = () => { front.emissive.set('#fff'); front.emissiveIntensity = dark.matches ? 0.42 : 0.06 }; glow(); dark.addEventListener('change', glow) // the machine's lamps
  const back = new T.MeshStandardMaterial({ map: empty, color: '#efe8d6', roughness: 0.9, alphaTest: 0.5, side: T.BackSide })
  const face = new T.Mesh(sheet, front), rear = new T.Mesh(sheet, back); face.receiveShadow = rear.receiveShadow = true
  // The shadow comes from a plain copy: a cut-out shadow would need its own program.
  const caster = new T.Mesh(sheet, new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: T.DoubleSide })); caster.castShadow = true
  for (const m of [face, rear, caster]) m.frustumCulled = false
  const paper = new T.Group(); paper.add(face, rear, caster); paper.visible = false; group.add(paper)
  // The mouth of the printer: a brass lip with a dark slit.
  const lip = new T.Mesh(new T.RoundedBoxGeometry(wide + 0.22, 0.075, 0.13, 4, 0.03), metal('#ffc766', { roughness: 0.22 })); lip.position.set(slot.x, slot.y - 0.02, slot.z - 0.05); lip.rotation.x = -0.3; lip.castShadow = lip.receiveShadow = true
  const slit = new T.Mesh(new T.RoundedBoxGeometry(wide + 0.08, 0.026, 0.02, 2, 0.009), new T.MeshBasicMaterial({ color: '#0a1626' })); slit.position.set(0, 0.004, 0.061); lip.add(slit); group.add(lip)
  // The machine brings its own painted floor shadow, so the paper needs a small floor that catches its own.
  const floor = new T.Mesh(new T.PlaneGeometry(3.4, 1.7).rotateX(-Math.PI / 2), new T.ShadowMaterial({ color: '#0b3f66', opacity: 0 })); floor.position.set(0.2, 0.018, 2.15); floor.receiveShadow = true; group.add(floor)
  const hit = new T.Mesh(new T.BoxGeometry(wide + 0.08, 0.84, 0.1), new T.MeshBasicMaterial({ visible: false })); hit.userData.action = { ticket: true, drag: true }; hit.scale.setScalar(1e-4); group.add(hit)

  // "Take me", until somebody has done it once.
  const tag = pill(0.86, 0.3); tag.paint('Take me'); tag.mesh.material.depthTest = false; tag.mesh.visible = false; tag.mesh.userData.action = hit.userData.action; group.add(tag.mesh)
  const tip = new T.Mesh(new T.ShapeGeometry(new T.Shape([[0, 0.09], [0, -0.09], [-0.1, 0]].map(p => new T.Vector2(...p)))), new T.MeshBasicMaterial({ color: '#fff', toneMapped: false })); tip.position.x = -0.42; tag.mesh.add(tip)

  // state: 'none', 'print', 'held' (in the slot), 'drawn' (pulled by a hand), 'free' (torn off), 'back' (pulled in again)
  let taken = false, waited = 0, texture = null, state = 'none', out = 0, clock = 0, said = 0, hover = 0, over = false, still = false, lean = [0, 0], pull = [0, 0], goal = { x: 0, y: 0 }, free = null, next = null
  const v = new T.Vector3(), turn = new T.Euler()

  /** The paper as it stands in the slot: forward out of the tray, then up, and its end curls back. */
  function stand(length, time) {
    const steps = 60, part = length / steps, y = [slot.y], z = [slot.z], sway = still ? 0 : Math.sin(time * 1.3) * 0.025 + Math.sin(time * 2.9) * 0.01
    for (let i = 0; i < steps; i++) {
      const s = (i + 0.5) * part, end = length - s
      const angle = 0.95 + 0.5 * smooth(s / 0.4) + 1.15 * smooth(1 - end / 0.42) ** 2 * clamp(length / 0.5) + (sway - pull[0] * 0.5) * s
      y.push(y[i] + Math.sin(angle) * part); z.push(z[i] + Math.cos(angle) * part)
    }
    for (let i = 0; i < at.count; i++) {
      const s = length - (1 - uv.getY(i)) * tall, k = clamp(s / length) * steps, a = Math.min(steps - 1, Math.floor(k)), f = k - a, inside = s < 0
      const u = uv.getX(i), ear = clamp(u * 1.15 + uv.getY(i) * 1.15 - 1.72, 0, 1) ** 2 * clamp(length - 0.35) // one corner bends towards you
      const x = (u - 0.5) * wide, tilt = lean[0] * Math.max(0, s) ** 1.6
      at.setXYZ(i, slot.x + x + tilt, (inside ? slot.y - 0.03 : mix(y[a], y[a + 1], f)) - x * tilt * 0.7 - ear * 0.16, (inside ? slot.z - 0.06 : mix(z[a], z[a + 1], f)) - x * x * 0.16 * clamp(s) + ear * 0.62)
    }
    done()
  }
  /** The torn-off paper: bent around its middle, moved and turned as a whole. */
  function fly() {
    const { bend } = free
    for (let i = 0; i < at.count; i++) {
      const x = (uv.getX(i) - 0.5) * wide, s = (uv.getY(i) - 0.5) * tall, a = s * bend
      v.set(x, Math.abs(bend) < 1e-3 ? s : Math.sin(a) / bend, Math.abs(bend) < 1e-3 ? 0 : -(1 - Math.cos(a)) / bend).applyEuler(turn.set(free.rx, free.ry, free.rz)).add(free.at)
      at.setXYZ(i, v.x, v.y, v.z)
    }
    done()
  }
  function done() { at.needsUpdate = true; sheet.computeVertexNormals() }

  function rip(by) {
    if (state !== 'held' && state !== 'drawn' && state !== 'print') return
    sound('tear'); taken = true; tag.mesh.visible = false
    free = { at: new T.Vector3(slot.x + lean[0] * 0.5, slot.y + out * 0.62, slot.z + 0.42), rx: -0.12, ry: 0, rz: -lean[0] * 0.5, bend: 0.75, by, age: 0, x: 0, y: 0, vx: 0 }
    if (by === 'hand') Object.assign(free, { x: goal.x, y: goal.y })
    state = 'free'
  }

  const api = {
    group, hot: [hit, tag.mesh],
    /** Called when the ticket should turn into the big card. */
    take: null,
    /** Prints a new ticket. `picture`: a canvas with the finished drawing. */
    print(picture, how) {
      const start = () => {
        texture?.dispose(); texture = new T.CanvasTexture(picture); texture.colorSpace = T.SRGBColorSpace; texture.anisotropy = 8
        front.map = back.map = front.emissiveMap = texture; state = 'print'; clock = how === 'still' ? 1e3 : 0; said = 0; out = 0; lean = [0, 0]; pull = [0, 0]; next = null
      }
      if (state === 'none' || how === 'still') start(); else { next = start; state = 'back' }
    },
    /** Takes the old ticket away. */
    clear() { next = null; if (state !== 'none') { if (state === 'free') { state = 'none'; paper.visible = false; free = null } else state = 'back' } },
    busy: () => state === 'print' || state === 'back' || state === 'free',
    over(yes) { over = yes },
    drag(phase, { dx, dy, tap, onPlane, event }) {
      if (phase === 'end') {
        if (tap) return rip('tap')
        if (state === 'drawn') state = 'held'
        if (state === 'free' && free.by === 'hand') { Object.assign(free, { by: 'tap', age: 0.12, x: goal.x, y: goal.y }) }
        return
      }
      const p = onPlane(nearPlane); if (p) goal = { x: p.x, y: p.y }
      if (phase === 'move' && (state === 'held' || state === 'drawn')) {
        state = 'drawn'; const far = Math.hypot(dx, dy)
        lean[0] = clamp(dx / 260, -0.45, 0.45); pull[0] = clamp((Math.abs(dy) + Math.abs(dx) * 0.4) / 150, 0, 0.7)
        if (far > (event.pointerType === 'touch' ? 46 : 64)) rip('hand')
      }
    },
    /** The corners of the torn-off paper in the scene: top left, top right, bottom right, bottom left. */
    corners: () => [along * 0, across, (along + 1) * (across + 1) - 1, along * (across + 1)].map(i => group.localToWorld(new T.Vector3().fromBufferAttribute(at, i))),
    update(dt, time, calm, real = dt) {
      still = calm; hover = ease(hover, over || state === 'drawn' ? 1 : 0, 10, dt)
      tag.mesh.visible = !taken && state === 'held' && waited > 0.35; waited = state === 'held' ? waited + dt : 0
      if (state === 'none') { floor.material.opacity = 0; hit.scale.setScalar(1e-4); tag.mesh.scale.setScalar(1e-4); return }
      if (state === 'print') {
        clock += real; const n = clamp((clock - first) / lineTime, 0, lines), line = Math.floor(n)
        out = shown * Math.min(1, (line + smooth((n - line) / 0.6)) / lines)
        if (n > 0 && line > said - 1 && said < lines) { said++; sound('print', { line }) }
        if (n >= lines) state = 'held'
      } else if (state === 'back') { out -= dt * 3.2; if (out <= 0) { out = 0; state = 'none'; paper.visible = false; next?.(); return } }
      paper.visible = out > 0.02; floor.material.opacity = 0.3 * clamp(out / 0.4)
      if (state === 'free') {
        free.age += dt; const hand = free.by === 'hand', k = 1 - Math.exp(-(hand ? 16 : 13) * dt)
        const aim = hand ? v.set(goal.x, goal.y, 2.2) : v.set(free.x || 0.1, Math.max(free.y, 1.75), 2.9), was = free.at.x
        free.at.lerp(aim, k); free.vx = ease(free.vx, (free.at.x - was) / dt, 12, dt)
        free.rz = ease(free.rz, clamp(-free.vx * 0.09, -0.5, 0.5), 10, dt); free.rx = ease(free.rx, -0.1, 8, dt); free.ry = ease(free.ry, clamp(free.vx * 0.08, -0.4, 0.4) + 0.2, 8, dt); free.bend = ease(free.bend, hand ? 0.55 : 0.08, 9, dt)
        fly(); hit.scale.setScalar(1e-4)
        if (!hand && free.age > 0.3) { api.take?.(api.corners()); state = 'none'; paper.visible = false; free = null; floor.material.opacity = 0 }
        return
      }
      if (state !== 'drawn') { lean = spring(...lean, 0, dt, 180, 11); pull = spring(...pull, 0, dt, 200, 13) }
      // Every few seconds it gives a small tug: this can be taken.
      if (state === 'held' && !still && waited % 3.4 > 3.2) pull[1] += dt * 14
      tag.mesh.position.set(slot.x + 1.14 + (still ? 0 : Math.sin(time * 2.6) * 0.03), 0.66, slot.z + 0.4)
      stand(out + hover * 0.05 + pull[0] * 0.12, time)
      const ready = state === 'held' || state === 'drawn' || out > 0.5 && state === 'print'
      if (ready) { hit.scale.setScalar(1); hit.position.set(slot.x, 0.6, slot.z + 0.2) } else hit.scale.setScalar(1e-4)
      tag.mesh.scale.setScalar(tag.mesh.visible ? 1 : 1e-4) // a hidden label must not catch the pointer: it hangs in front of the coins
    }
  }
  return api
}
