// Everything a hand can do to the luck machine: coins to carry, a lever with weight, a globe to rattle,
// a dial, a switch, and the machine itself, which turns a little. The page's own controls do the same things.
import { T, clamp, colours, ease, enamel, metal, mix, shadows, sign, smooth, spring } from './kit.js'
import { sound } from './sound.js'

const letters = ['r', 'c', 'p', 'q'], costs = ['real', 'modern', 'low'], step = 1.1
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), up = V(0, 1, 0), xAxis = V(1, 0, 0), zAxis = V(0, 0, 1)
const coinSize = 0.28, lean = 1.17, deep = 0.075 // a coin in the stand leans back; `deep` is the floor of its groove

/** The low stand in front of the machine: a groove for every coin that is not in use. */
function stand() {
  const group = new T.Group(), gap = 0.66, high = 0.2, round = (w, d, r = d / 2) => {
    const s = new T.Shape(), x = w / 2 - r, y = d / 2 - r
    s.absarc(x, y, r, 0, Math.PI / 2).absarc(-x, y, r, Math.PI / 2, Math.PI).absarc(-x, -y, r, Math.PI, Math.PI * 1.5).absarc(x, -y, r, Math.PI * 1.5, Math.PI * 2); s.closePath(); return s
  }
  const flat = (shape, depth, bevel, y, segments = 3) => new T.ExtrudeGeometry(shape, { depth: Math.max(0.001, depth - bevel * 2), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: segments, curveSegments: 12 }).rotateX(-Math.PI / 2).translate(0, y + bevel, 0)
  const at = letters.map((_, i) => (i - 1.5) * gap), top = round(2.86, 0.52), rims = []
  for (const x of at) {
    const move = p => { p.x += x; return p }, points = round(0.56, 0.25, 0.1).getPoints(8).map(move)
    top.holes.push(new T.Shape(points)); const rim = new T.Shape(round(0.61, 0.3, 0.125).getPoints(8).map(move)); rim.holes.push(new T.Shape(points)); rims.push(flat(rim, 0.03, 0.009, high - 0.012, 2))
  }
  group.add(new T.Mesh(flat(top, high - 0.055, 0.03, 0.055), enamel(colours.cream)), new T.Mesh(flat(round(2.92, 0.58), 0.065, 0.02, 0), enamel(colours.orange)), new T.Mesh(T.mergeGeometries(rims), metal('#ffc766', { roughness: 0.2 })))
  // Each groove is lined with the colour of its coin, so that an empty one says who lives there.
  const lining = new T.Shape(round(0.575, 0.265, 0.108).getPoints(8)); lining.holes.push(new T.Shape(round(0.535, 0.225, 0.088).getPoints(8)))
  const cups = at.map((x, i) => {
    const cup = T.mergeGeometries([flat(lining, high - deep - 0.012, 0, deep), flat(round(0.57, 0.26, 0.105), 0.01, 0, deep - 0.009)]).translate(x, 0, 0), { r, g, b } = new T.Color(colours[letters[i]]).lerp(new T.Color(colours.ink), 0.12), n = cup.attributes.position.count
    cup.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3).map((_, k) => [r, g, b][k % 3]), 3)); return cup
  })
  group.add(new T.Mesh(T.mergeGeometries(cups), enamel('#ffffff', { vertexColors: true })))
  return { group: shadows(group, false), at }
}

export function handle({ group, rig, body, props, view, stock, nest, bowl, under, on, camera }) {
  const get = (root, name) => root.getObjectByName(name), hot = [], turn = new T.Quaternion(), spare = new T.Quaternion(), a = V(), b = V()
  const zone = (parent, geometry, action, y = 0) => { const m = new T.Mesh(geometry, new T.MeshBasicMaterial({ visible: false })); m.position.y = y; m.userData.action = action; parent.add(m); hot.push(m); return m }
  let state = null, touched = false, first = true, held = null, still = false, small = null, shadow = 0

  // ---- the machine rocks a little on its feet
  const rock = { x: [0, 0], z: [0, 0] }, jolt = (x, z = 0) => { if (!still) { rock.x[1] += x; rock.z[1] += z } }

  // ---- the stand, the sockets and their light
  const rack = stand(); group.add(rack.group); const rackShade = under(4.3, 1.9)
  const light = sign(256, 256, c => { const g = c.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, 'rgba(255,255,255,.5)'); g.addColorStop(0.5, 'rgba(255,255,255,.34)'); g.addColorStop(0.62, 'rgba(255,255,255,1)'); g.addColorStop(0.7, 'rgba(255,255,255,.95)'); g.addColorStop(0.78, 'rgba(255,255,255,.28)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256) }); light.paint()
  body.updateWorldMatrix(true, true)
  const seats = letters.map((letter, i) => {
    const slot = get(body, `Slot_${letter}`), at = slot.getWorldPosition(V()), q = slot.getWorldQuaternion(new T.Quaternion()), out = V(0, 1, 0).applyQuaternion(q)
    const glow = new T.Mesh(new T.PlaneGeometry(0.93, 0.93).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: light.texture, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }))
    glow.position.copy(at).addScaledVector(out, 0.1); glow.quaternion.copy(q); glow.renderOrder = 2; rig.add(glow)
    return { i, at, turn: q, out, glow, bright: 0, world: V(), worldTurn: new T.Quaternion(), worldOut: V() }
  })

  // ---- coins
  const coins = letters.map((letter, i) => {
    const object = new T.Group(), copy = shadows(get(props, `Token_${letter}`).clone()); copy.position.set(0, 0, 0); object.add(copy); group.add(object)
    zone(object, new T.CylinderGeometry(0.35, 0.35, 0.24, 20), { token: letter, drag: true }, 0.08)
    const roll = [0.1, -0.13, 0.07, -0.09][i]
    return { letter, i, object, copy, colour: new T.Color(colours[letter]), stand: { at: V(), turn: new T.Quaternion().setFromAxisAngle(xAxis, lean).multiply(new T.Quaternion().setFromAxisAngle(up, roll)) }, seat: null, old: null, want: 0, mode: 'rest', at: V(), speed: V(), turn: new T.Quaternion(), t: 0, landed: 9, hard: 0, lift: 0, up: 0, tiltX: [0, 0], tiltZ: [0, 0], shade: under(1.05, 0.7), close: null }
  })
  // The shadow that the coin in the hand throws on the machine behind it.
  const dark = sign(128, 128, c => { const g = c.createRadialGradient(64, 64, 22, 64, 64, 64); g.addColorStop(0, 'rgba(6,18,34,.75)'); g.addColorStop(0.45, 'rgba(6,18,34,.42)'); g.addColorStop(1, 'rgba(6,18,34,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128) }); dark.paint()
  const cast = new T.Mesh(new T.PlaneGeometry(0.86, 0.86), new T.MeshBasicMaterial({ map: dark.texture, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); cast.renderOrder = 7; cast.visible = false; group.add(cast)
  const free = i => !coins.some(c => c.seat === i || (c.mode === 'held' && c.old === i))
  /** Where a coin belongs now. */
  const home = c => c.seat === null ? { at: c.stand.at, turn: c.stand.turn, out: up } : { at: seats[c.seat].world, turn: seats[c.seat].worldTurn, out: seats[c.seat].worldOut }
  function fly(c, { speed, flips = 1 }) {
    const goal = home(c), far = c.at.distanceTo(goal.at)
    c.mode = 'fly'; c.from = { at: c.at.clone(), turn: c.turn.clone(), speed: speed.clone() }; c.long = clamp(0.36 + far * 0.1, 0.36, 0.72); c.flips = flips; c.t = 0
    c.hard = clamp(0.55 + far * 0.2, 0.5, 1)
  }
  const hop = c => fly(c, { speed: V(0, 5.4, c.seat === null ? 1.6 : -0.4) })
  function land(c) {
    c.mode = 'rest'; c.landed = 0; c.speed.set(0, 0, 0); sound('land', { into: c.seat !== null, hard: c.hard })
    if (c.seat !== null) { jolt(0.05 * c.hard, -(seats[c.seat].at.x) * 0.02) }
  }

  // ---- lever, switch, dial
  const lever = get(body, 'Lever'), exit = get(body, 'ExitSwitch'), knob = get(body, 'Knob')
  const rest = { lever: lever.quaternion.clone(), exit: exit.quaternion.clone(), knob: knob.quaternion.clone() }
  zone(lever, new T.CylinderGeometry(0.42, 0.42, 1.9), { lever: true, drag: true }, 0.7)
  zone(exit, new T.CylinderGeometry(0.25, 0.2, 0.66), { exit: true, drag: true }, 0.24)
  zone(knob, new T.CylinderGeometry(0.31, 0.31, 0.3), { knob: true, drag: true }, 0.12)
  zone(bowl, new T.SphereGeometry(0.56, 20, 14), { globe: true, drag: true, soft: true })
  const white = new T.Color('#fff3dc')
  const pull = { angle: [0, 0], goal: null, down: false, tick: 0, auto: 0 }, flip = { angle: [-0.45, 0], goal: null }, dial = { angle: [step, 0], goal: null, raw: 0, last: 0, at: V(), turn: new T.Quaternion(), out: V() }
  const stop = () => step - costs.indexOf(state.costs) * step

  // ---- marbles that jump in the globe
  const jump = new Float32Array(nest.length * 3), rush = new Float32Array(nest.length * 3); let lively = false, rub = null
  /** Shakes the marbles near a point of the globe. Without a point: all of them. */
  function rattle(power, point) {
    if (still || !stock.count) return
    lively = true; if (point) bowl.worldToLocal(a.copy(point))
    for (let i = 0; i < stock.count; i++) {
      const near = point ? clamp(1.25 - Math.hypot(nest[i][0] - a.x, nest[i][1] - a.y, nest[i][2] - a.z) * 1.1, 0.12, 1) : 1, p = power * near * (0.4 + Math.random() * 0.8)
      rush[i * 3] += (Math.random() - 0.5) * p * 1.3; rush[i * 3 + 1] += p * (0.5 + 0.7 * clamp((nest[i][1] + 0.5) * 1.6)); rush[i * 3 + 2] += (Math.random() - 0.5) * p * 1.3
    }
    sound('rattle', { hard: clamp(power / 3) })
  }
  function shake(dt) {
    if (!lively) return
    lively = false
    for (let i = 0; i < nest.length; i++) {
      const k = i * 3, [x, y, z] = nest[i]
      rush[k + 1] -= 11 * dt
      for (const n of [k, k + 2]) rush[n] += (-jump[n] * 42 - rush[n] * 3.2) * dt
      for (let n = k; n < k + 3; n++) jump[n] += rush[n] * dt
      if (jump[k + 1] < 0) { jump[k + 1] = 0; rush[k + 1] = rush[k + 1] < -0.5 ? -rush[k + 1] * 0.42 : 0 }
      // The glass holds them in.
      const px = x + jump[k], py = y + jump[k + 1], pz = z + jump[k + 2], r = Math.hypot(px, py, pz), most = Math.max(0.43, Math.hypot(x, y, z))
      if (r > most) { const s = most / r, out = (rush[k] * px + rush[k + 1] * py + rush[k + 2] * pz) / r; jump[k] = px * s - x; jump[k + 1] = Math.max(0, py * s - y); jump[k + 2] = pz * s - z; if (out > 0) { rush[k] -= 1.5 * out * px / r; rush[k + 1] -= 1.5 * out * py / r; rush[k + 2] -= 1.5 * out * pz / r } }
      if (Math.abs(jump[k]) + jump[k + 1] + Math.abs(jump[k + 2]) > 0.002 || Math.abs(rush[k]) + Math.abs(rush[k + 1]) + Math.abs(rush[k + 2]) > 0.06) lively = true; else jump[k] = jump[k + 1] = jump[k + 2] = rush[k] = rush[k + 1] = rush[k + 2] = 0
    }
  }

  // ---- turning the whole machine
  const spin = { yaw: [0, 0], pitch: [0, 0], goal: null }

  // ---- how the hand moves things
  /** A plane in front of the machine that faces the camera: a coin in the hand moves on it. */
  const face = V(0, 0.13, 1), sheet = new T.Plane(), eye = () => camera().position
  function setSheet() { face.copy(eye()).sub(a.set(...view.look)).normalize(); sheet.setFromNormalAndCoplanarPoint(face, b.set(0, 1, 1.78)) }
  /** Where a point appears on that plane, seen from the camera. */
  function seen(p, to) { const from = eye(), d = to.copy(p).sub(from), t = -(sheet.normal.dot(from) + sheet.constant) / sheet.normal.dot(d); return to.multiplyScalar(t).add(from) }
  /** Pixels for one unit of the scene. */
  const unit = () => { const c = camera(); return c.view.fullHeight / (2 * Math.tan(c.fov * Math.PI / 360) * c.position.distanceTo(a.set(...view.look))) }

  /** The free socket nearest to the coin in the hand, or to the finger itself. Leaves the coin's goal in b. */
  function nearest(c) {
    b.copy(c.aim).add(c.grip); b.x = clamp(b.x, -3.6, 3.4); b.y = clamp(b.y, 0.5, 6.4)
    let best = null, far = c.old === null ? 0.56 : 0.66
    for (const s of seats) { if (!(free(s.i) || s.i === c.old)) continue; const p = seen(s.world, a), d = Math.min(p.distanceTo(b), p.distanceTo(c.aim) + 0.06); if (d < far) { far = d; best = s } }
    return [best, far]
  }

  const moves = {
    token: {
      start(c, { event, onPlane }) {
        setSheet(); const p = onPlane(sheet); if (!p) return
        held = c; c.old = c.seat; c.mode = 'held'; c.grip = seen(c.at, V()).sub(p); c.aim = p.clone(); c.finger = event.pointerType === 'touch' ? 0.42 : 0.04; c.close = null; c.tiltX = [0, 0]; c.tiltZ = [0, 0]; c.lift = 0
        if (c.old !== null) c.seat = null
        sound('lift')
      },
      move(c, { onPlane }) { if (held === c) { const p = onPlane(sheet); if (p) c.aim.copy(p) } },
      end(c, { tap, event, onPlane }) {
        if (held !== c) return
        // Asked again at the last place of the hand: on a slow computer the last picture is old.
        const p = event.type === 'pointerup' && onPlane(sheet); if (p) c.aim.copy(p)
        const from = c.old, [near] = nearest(c); held = null
        c.seat = tap ? from : near ? near.i : null; c.old = null
        if (tap) return fly(c, { speed: V(), flips: 0 }) // a tap toggles the coin: press() does that
        const speed = c.speed.clone().clampLength(0, 9), into = c.seat !== null
        if (into) speed.multiplyScalar(0.25); else speed.y += 1.2
        fly(c, { speed, flips: !into && c.speed.length() > 5.5 ? 1 : 0 }); if (into) c.long = 0.2
        if (into !== !!c.want) on.press({ token: c.letter })
        if (!into && c.want) { c.seat = from; fly(c, { speed, flips: 0 }); sound('no') } // the last coin has to stay
      }
    },
    lever: {
      start() { pull.goal = pull.angle[0]; pull.down = false; pull.tick = 0 },
      move(_, { dy }) {
        const u = Math.max(0, dy / unit() / 1.2)
        if (!pull.down && u > 0.88) { pull.down = true; jolt(0.2, 0.05); rattle(1.5); on.pull() } else if (pull.down && u < 0.62) { pull.down = false; sound('ratchet', { at: 1 }) }
        // The further it goes, the harder it gets, until it clicks.
        pull.goal = pull.down ? 1.1 : 0.84 * (1 - (1 - clamp(u / 0.88)) ** 1.8) - clamp(-dy / 400, 0, 0.1)
        const tick = Math.floor(pull.goal / 0.13); if (tick !== pull.tick && !pull.down) { if (tick > pull.tick) sound('ratchet', { at: pull.goal }); pull.tick = tick }
      },
      end(_, { tap }) { pull.goal = null; if (tap && !pull.down) on.pull(); pull.down = false }
    },
    exit: {
      start() { flip.goal = flip.angle[0]; flip.from = state.exit ? 0.45 : -0.45 },
      move(_, { dy }) {
        const v = clamp(flip.from + dy / unit() * 1.7, -0.55, 0.55), side = v > 0.1 ? true : v < -0.1 ? false : state.exit
        if (side !== state.exit) { sound('switch', { on: side }); jolt(side ? 0.03 : -0.03); on.press({ exit: true }) }
        flip.goal = mix(state.exit ? 0.45 : -0.45, v, 0.45)
      },
      end() { flip.goal = null }
    },
    knob: {
      start(_, info) { dial.raw = stop(); dial.goal = dial.raw; dial.last = moves.knob.angle(info) },
      /** The direction from the middle of the dial to the finger, as seen on the desk. */
      angle({ onPlane }) { const p = onPlane(new T.Plane().setFromNormalAndCoplanarPoint(dial.out, dial.at)); if (!p) return null; p.sub(dial.at).applyQuaternion(spare.copy(dial.turn).invert()); return Math.hypot(p.x, p.z) < 0.07 ? null : Math.atan2(p.x, p.z) },
      move(_, info) {
        const angle = moves.knob.angle(info); if (angle === null) return
        if (dial.last !== null) { const d = angle - dial.last; dial.raw = clamp(dial.raw + Math.atan2(Math.sin(d), Math.cos(d)), -step - 0.7, step + 0.7) }
        dial.last = angle
        const i = clamp(Math.round((step - dial.raw) / step), 0, 2), at = step - i * step, off = dial.raw - at
        // Each stop holds the dial for a moment, then lets go.
        dial.goal = at + (Math.abs(dial.raw) > step ? off * 0.22 : off * Math.min(1, Math.abs(off) / (step / 2)))
        if (costs[i] !== state.costs) { sound('switch', { on: i > costs.indexOf(state.costs) }); on.press({ costs: costs[i] }) }
      },
      end() { dial.goal = null }
    },
    globe: {
      start(_, { event }, hit) { rub = { x: event.clientX, y: event.clientY, point: hit.point.clone() } },
      move(_, { event }) { const far = Math.hypot(event.clientX - rub.x, event.clientY - rub.y); if (far < 7) return; rub.x = event.clientX; rub.y = event.clientY; rattle(clamp(far / 8, 0.8, 2.8), rub.point); jolt(0, clamp(far / 900, 0, 0.03)) },
      end(_, { tap }) { if (tap) { sound('glass'); rattle(4.6, rub.point); jolt(-0.04) } rub = null }
    },
    turn: {
      start() { spin.goal = { yaw: spin.yaw[0], pitch: spin.pitch[0], yaw0: spin.yaw[0], pitch0: spin.pitch[0] } },
      move(_, { event, dx, dy }) { const s = unit() * 2.6; spin.goal.yaw = clamp(spin.goal.yaw0 - 0.62 * Math.tanh(dx / s), -0.62, 0.62); if (event.pointerType !== 'touch') spin.goal.pitch = clamp(spin.goal.pitch0 + 0.17 * Math.tanh(dy / s), -0.09, 0.17) },
      end() { spin.goal = null }
    }
  }
  const kindOf = action => action.token ? 'token' : ['lever', 'exit', 'knob', 'globe', 'turn'].find(k => action[k])
  const coinOf = action => coins.find(c => c.letter === action.token)
  let brush = null

  const api = {
    hot, bare: { turn: true, drag: true, soft: true }, jump, rattle,
    drag(phase, hit, info) { if (phase === 'start') touched = true; moves[kindOf(hit.action)]?.[phase]?.(coinOf(hit.action), info, hit) },
    over(hit) {
      for (const c of coins) c.lift = hit?.action.token === c.letter ? 1 : 0
      // The mouse alone already tickles the marbles.
      if (hit?.action.globe) { const far = brush ? brush.distanceTo(hit.point) : 0; if (far > 0.03) rattle(clamp(far * 7, 0.25, 1.1), hit.point); brush = hit.point.clone() } else brush = null
    },
    /** The page or the hand chose another strategy. */
    set(next, how) {
      state = next; const jumpTo = how === 'still'
      if (!first && !jumpTo) touched = true
      for (const c of coins) {
        const want = next.mix.includes(c.letter) ? 1 : 0
        if (want !== c.want) {
          if (!first) sound('coin', { into: !!want })
          c.want = want
          if (c.mode === 'held') continue
          if (first) { c.seat = c.i; c.landed = -0.7 - c.i * 0.13; c.hard = 1 } // the coins are in, as on the loading picture, and give a little jump
          else if (want && c.seat === null) { c.seat = free(c.i) ? c.i : [0, 1, 2, 3].find(free); pose(); hop(c) } else if (!want && c.seat !== null) { c.seat = null; pose(); hop(c) }
        }
      }
      if (jumpTo) { pose(); for (const c of coins) if (c.mode !== 'held') { c.mode = 'rest'; c.landed = 9 } }
      first = false
    },
    /** The page's button pulls the lever: it swings down and back by itself. */
    swing() { touched = true; if (pull.goal === null) { pull.auto = 0.17; jolt(0.17, 0.04); rattle(1.2) } },
    update(dt, time, { real = dt, still: calm, narrow, tried, quiet }) {
      still = calm
      if (small !== narrow) layout(narrow)
      const drive = (s, goal, k, d) => { if (still) { s[0] = goal; s[1] = 0 } else [s[0], s[1]] = spring(s[0], s[1], goal, dt, k, d) }

      // the machine: turned by hand, rocked by what happens to it
      drive(spin.yaw, spin.goal?.yaw ?? 0, spin.goal ? 320 : 62, spin.goal ? 30 : 8.5); drive(spin.pitch, spin.goal?.pitch ?? 0, spin.goal ? 320 : 62, spin.goal ? 30 : 8.5)
      view.yaw = 0.2 + spin.yaw[0]; view.pitch = 0.13 + spin.pitch[0]

      // lever
      if (pull.auto > 0) pull.auto -= dt
      const twitch = !tried && !still && pull.goal === null && time % 6.4 > 2.95 && time % 6.4 < 3.2 ? 0.42 : 0
      drive(pull.angle, pull.goal ?? (pull.auto > 0 ? 1.1 : twitch), pull.goal !== null ? (pull.down ? 1500 : 420) : pull.auto > 0 ? 620 : 150, pull.goal !== null ? (pull.down ? 40 : 36) : pull.auto > 0 ? 34 : 10.5)
      if (pull.angle[0] > 1.13) pull.angle = [1.13, -pull.angle[1] * 0.25]
      lever.quaternion.copy(rest.lever).multiply(turn.setFromAxisAngle(xAxis, clamp(pull.angle[0], -0.26, 1.13)))
      drive(rock.x, pull.angle[0] * 0.007, 210, 8); drive(rock.z, 0, 210, 8)
      rig.rotation.set(clamp(rock.x[0], -0.02, 0.025), 0, clamp(rock.z[0], -0.02, 0.02)); pose()

      drive(flip.angle, flip.goal ?? (state.exit ? 0.45 : -0.45), flip.goal !== null ? 700 : 260, flip.goal !== null ? 34 : 15); exit.quaternion.copy(rest.exit).multiply(turn.setFromAxisAngle(xAxis, flip.angle[0]))
      drive(dial.angle, dial.goal ?? stop(), dial.goal !== null ? 900 : 240, dial.goal !== null ? 46 : 16); knob.quaternion.copy(rest.knob).multiply(turn.setFromAxisAngle(up, dial.angle[0]))

      // A coin that is not used hops towards its socket until somebody touches the machine.
      const beat = time % 6.4 - 4.7, teaser = !touched && !still && quiet && beat > 0 && beat < 1.25 ? coins.findLast(c => c.seat === null && c.mode === 'rest') : null

      for (const c of coins) {
        const goal = home(c)
        if (c.mode === 'held') {
          // which socket is near?
          c.grip.lerp(a.set(0, c.finger, 0), 1 - Math.exp(-9 * dt)); const [best, far] = nearest(c)
          if (best !== c.close) { c.close = best; if (best) sound('near') }
          const grip = best ? smooth((0.66 - far) / 0.42) : 0
          if (best) { a.copy(best.world).addScaledVector(best.worldOut, 0.26); b.lerp(a, grip * 0.92) }
          if (still) c.at.copy(b); else for (const k of ['x', 'y', 'z']) [c.at[k], c.speed[k]] = spring(c.at[k], c.speed[k], b[k], dt, 520, 34)
          drive(c.tiltZ, clamp(-c.speed.x * 0.085, -0.75, 0.75) * (1 - grip), 190, 13); drive(c.tiltX, clamp(c.speed.y * 0.07, -0.5, 0.5) * (1 - grip), 190, 13)
          turn.setFromAxisAngle(up, view.yaw).multiply(spare.setFromAxisAngle(zAxis, c.tiltZ[0])).multiply(spare.setFromAxisAngle(up, -c.tiltZ[0] * 0.8)).multiply(spare.setFromAxisAngle(xAxis, 1.27 + c.tiltX[0]))
          if (best) turn.slerp(best.worldTurn, grip); c.turn.slerp(turn, still ? 1 : 1 - Math.exp(-22 * dt))
        } else if (c.mode === 'fly') {
          c.t += real; const k = still ? 1 : clamp(c.t / c.long), k2 = k * k, k3 = k2 * k
          if (k < 1) {
            // A thrown curve: leaves with the speed of the hand, arrives straight into its place.
            const { at, speed } = c.from, arrive = -(c.seat === null ? 1.5 : 1.7)
            for (const n of ['x', 'y', 'z']) c.at[n] = (2 * k3 - 3 * k2 + 1) * at[n] + (k3 - 2 * k2 + k) * speed[n] * c.long * 1.25 + (3 * k2 - 2 * k3) * goal.at[n] + (k3 - k2) * goal.out[n] * arrive
            c.turn.copy(c.from.turn).slerp(goal.turn, smooth(k)); if (c.flips) c.turn.multiply(turn.setFromAxisAngle(xAxis, smooth(k) * Math.PI * 2 * c.flips))
          } else { c.at.copy(goal.at); c.turn.copy(goal.turn); land(c) }
        } else {
          c.landed += real; c.at.copy(goal.at); c.turn.copy(goal.turn)
          let s = c.landed, u = 1.75 * c.hard, high = 0
          if (s > 0 && s < 1 && !still) { for (let i = 0; i < 4; i++, u *= 0.5) { const long = 2 * u / 22; if (s < long) { high = u * s - 11 * s * s; break } s -= long } 
            // In a socket it rattles flat; in its groove it rolls to and fro like on a spring.
            if (c.seat !== null) c.turn.multiply(turn.setFromAxisAngle(zAxis, 0.11 * c.hard * Math.exp(-8 * c.landed) * Math.sin(c.landed * 42)))
            else c.turn.multiply(turn.setFromAxisAngle(up, (c.at.x > (c.from?.at.x ?? 0) ? -0.5 : 0.5) * c.hard * Math.exp(-5.5 * c.landed) * Math.sin(c.landed * 19))) }
          c.up = still ? c.lift : ease(c.up, c.lift, 14, dt); c.at.addScaledVector(goal.out, high + c.up * 0.1)
          if (c === teaser) {
            // two hops: a small one, then a big one that falls short
            const one = beat < 0.36, k = one ? beat / 0.36 : clamp((beat - 0.36) / 0.72), arc = 4 * k * (1 - k), slot = seats.find(x => free(x.i))
            c.at.y += arc * (one ? 0.13 : 0.62); if (!one) { c.at.x += (slot.world.x - c.at.x) * arc * 0.3; c.at.z -= arc * 0.06; c.turn.multiply(turn.setFromAxisAngle(up, Math.sin(k * Math.PI * 2) * 0.34)) }
            slot.tease = one ? 0 : arc
          }
        }
        c.object.position.copy(c.at); c.object.quaternion.copy(c.turn); c.big = still ? 1 : ease(c.big ?? 1, c.mode === 'held' ? 1.14 : 1, 12, dt); c.object.scale.setScalar(c.big)
        if (c.mode === 'held' || (c.mode === 'fly' && !held && c.at.z > 1.35)) {
          const inside = smooth((2.35 - Math.abs(c.at.x)) / 0.3) * smooth((c.at.y - 0.1) / 0.4) * smooth((5.75 - c.at.y) / 0.4), near = c.close ? 1 - smooth((0.6 - c.at.distanceTo(c.close.world)) / 0.3) : 1
          cast.position.copy(c.at).addScaledVector(face, -0.24); cast.position.x += 0.13; cast.position.y -= 0.19; cast.quaternion.copy(camera().quaternion); shadow = Math.max(shadow, inside * near)
        }
        // the soft shadow on the floor, lower right of the lamp
        const high = Math.max(0, c.at.y - 0.33), loose = c.mode !== 'rest' || c === teaser
        c.shade.visible = loose && c.at.z > 1.25; if (c.shade.visible) { c.shade.position.set(c.at.x + 0.05 + high * 0.22, 0.017, c.at.z - 0.05 - high * 0.2); c.shade.scale.setScalar(1 + high * 0.35); c.shade.material.opacity = clamp(high * 4) * clamp(1 - high / 3.4) }
      }

      cast.material.opacity = still ? shadow : ease(cast.material.opacity, shadow, 16, dt); cast.visible = cast.material.opacity > 0.01; shadow = 0

      // light in the sockets that can take the coin
      for (const s of seats) {
        const wanted = held && (free(s.i) || s.i === held.old) ? (held.close === s ? 0.85 : 0.42 + 0.14 * Math.sin(time * 5)) : s.tease ? s.tease * 0.6 : 0; s.tease = 0
        s.bright = still ? wanted : ease(s.bright, wanted, 14, dt); s.glow.visible = s.bright > 0.01; s.glow.material.opacity = s.bright; if (held) s.glow.material.color.copy(held.colour).lerp(white, 0.35); else s.glow.material.color.set('#ffd9a0')
      }
      shake(dt)
    }
  }
  /** Sockets and dial move with the machine. */
  function pose() {
    rig.updateMatrix()
    for (const s of seats) { s.world.copy(s.at).applyMatrix4(rig.matrix); s.worldTurn.multiplyQuaternions(rig.quaternion, s.turn); s.worldOut.copy(s.out).applyQuaternion(rig.quaternion) }
  }
  function layout(narrow) {
    small = narrow; const x = narrow ? 0.24 : 0.14, z = 1.94
    rack.group.position.set(x, 0, z); rackShade.position.set(x + 0.12, 0.015, z - 0.02)
    coins.forEach((c, i) => c.stand.at.set(x + rack.at[i], deep + coinSize * Math.sin(lean), z - 0.15))
  }
  layout(innerWidth < 901); for (const c of coins) { c.at.copy(c.stand.at); c.turn.copy(c.stand.turn) }
  knob.parent.getWorldPosition(dial.at); knob.parent.getWorldQuaternion(dial.turn); dial.out.copy(up).applyQuaternion(dial.turn); dial.at.addScaledVector(dial.out, 0.16); pose()
  return api
}
