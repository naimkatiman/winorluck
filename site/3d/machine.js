// The luck machine: tokens go in, the lever drops 250 marbles, the flag shows your strategy's real score.
import { T, backOut, clamp, colours, ease, enamel, metal, mix, model, random, shadows, sign, smooth, spring } from './kit.js'
import { bins, marbles, plan } from './luck.js'

const left = -1.6, floor = 1.5, top = 4.6, cell = 3.2 / bins, plane = 0.14, size = 0.05, scale = 0.88
const dividerTop = 3.02, rows = 7, rowGap = 0.185, firstRow = 4.36
const letters = ['r', 'c', 'p', 'q'], fall = 1.15, pour = 4.2
const slotX = { r: -1.45, c: -0.75, p: -0.05, q: 0.65 }

export async function machine(on) {
  const [body, props] = await Promise.all([model('machine'), model('tokens')])
  const group = new T.Group(), get = (root, name) => root.getObjectByName(name)
  group.add(shadows(body))
  const board = new T.Group(); group.add(board)

  // ---- pegs, dividers, marbles
  const pegs = [], half = cell / 2
  for (let r = 0; r < rows; r++) for (let i = 0; i <= bins; i++) {
    const x = left + i * cell + (r % 2 ? 0 : half)
    if (x > left + 0.03 && x < -left - 0.03) pegs.push([x, firstRow - r * rowGap])
  }
  const matrix = new T.Matrix4(), at = new T.Vector3(), turn = new T.Quaternion(), grow = new T.Vector3()
  const pegMesh = new T.InstancedMesh(new T.LatheGeometry([[0.011, 0], [0.011, 0.17], [0.026, 0.185], [0.03, 0.2], [0.024, 0.216], [0, 0.224]].map(p => new T.Vector2(...p)), 14).rotateX(Math.PI / 2), metal('#ffe2a0', { roughness: 0.3 }), pegs.length)
  pegs.forEach(([x, y], i) => pegMesh.setMatrixAt(i, matrix.makeTranslation(x, y, 0)))
  pegMesh.receiveShadow = true
  const wall = new T.InstancedMesh(new T.RoundedBoxGeometry(0.012, dividerTop - floor, 0.2, 2, 0.006), new T.MeshPhysicalMaterial({ color: '#cfe9f8', roughness: 0.12, transparent: true, opacity: 0.5 }), bins - 1)
  for (let i = 1; i < bins; i++) wall.setMatrixAt(i - 1, matrix.makeTranslation(left + i * cell, (dividerTop + floor) / 2, 0.12))
  wall.receiveShadow = true
  const ball = new T.InstancedMesh(new T.SphereGeometry(size * scale, 20, 14), new T.MeshPhysicalMaterial({ roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05 }), marbles)
  ball.instanceMatrix.setUsage(T.DynamicDrawUsage); ball.frustumCulled = false; ball.castShadow = true
  const plain = new T.Color('#f7fbff'), hit = new T.Color(colours.orange), tint = new T.Color()
  board.add(pegMesh, wall, ball)

  // The part of the board where luck did as well as you, tinted.
  const zone = new T.Mesh(new T.PlaneGeometry(1, 1).translate(0.5, 0.5, 0), new T.ShaderMaterial({
    transparent: true, depthWrite: false, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec2 u;void main(){gl_FragColor=vec4(.93,.27,.05,mix(.62,.1,smoothstep(0.,.85,u.y)));}'
  }))
  zone.position.set(left, floor, 0.012); zone.scale.y = top - floor; board.add(zone)
  const flag = new T.Group(); flag.add(shadows(get(props, 'Flag').clone(), true, false)); board.add(flag)
  flag.children[0].position.set(0, 0, 0); flag.scale.set(0.8, 1.86, 0.8); flag.position.set(0, floor, 0.262)

  const glass = new T.Mesh(new T.PlaneGeometry(3.2, 3.1), new T.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.07, roughness: 0.03, envMapIntensity: 1.6, depthWrite: false }))
  glass.position.set(0, 3.05, 0.31); glass.renderOrder = 3; board.add(glass)
  const shine = sign(256, 256, c => { const g = c.createLinearGradient(0, 0, 256, 256); for (const [s, a] of [[0, 0.3], [0.2, 0.14], [0.201, 0], [0.3, 0], [0.301, 0.12], [0.36, 0.09], [0.361, 0], [1, 0]]) g.addColorStop(s, `rgba(255,255,255,${a})`); c.fillStyle = g; c.fillRect(0, 0, 256, 256) })
  shine.paint()
  const streak = new T.Mesh(glass.geometry, new T.MeshBasicMaterial({ map: shine.texture, transparent: true, depthWrite: false, toneMapped: false }))
  streak.position.copy(glass.position).setZ(0.315); streak.renderOrder = 4; board.add(streak)

  // ---- the sign
  const words = sign(1300, 275, (c, w, h, big, small) => {
    c.fillStyle = colours.ink; c.fillRect(0, 0, w, h)
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'
    let px = 128; do c.font = `600 ${px}px Outfit, sans-serif`; while (c.measureText(big).width > w - 110 && (px -= 4) > 40)
    c.fillText(big, w / 2, small ? h * 0.4 : h * 0.53)
    if (small) { c.fillStyle = '#ffd9bd'; px = 56; do c.font = `600 ${px}px Outfit, sans-serif`; while (c.measureText(small).width > w - 90 && (px -= 2) > 24); c.fillText(small, w / 2, h * 0.78) }
  })
  const screen = get(body, 'Screen')
  screen.material = new T.MeshBasicMaterial({ map: words.texture, toneMapped: false }); words.texture.flipY = false
  const lamps = []
  for (let i = 1; i <= 9; i++) get(body, `Lamp_${i}`)?.traverse(o => { if (o.isMesh && o.material.name.startsWith('Lamp')) lamps.push(o) })
  for (const lamp of lamps) lamp.material = new T.MeshStandardMaterial({ color: '#fff1d6', emissive: '#ffb45e', emissiveIntensity: 0.2, roughness: 0.3, side: T.DoubleSide })

  // ---- things to press
  const lever = get(body, 'Lever'), exit = get(body, 'ExitSwitch'), knob = get(body, 'Knob')
  const hot = [], mark = (object, action) => { object.traverse(o => { o.userData.action = action; if (o.isMesh) hot.push(o) }); return object }
  mark(lever, { lever: true, drag: true }); mark(exit, { exit: true }); mark(knob, { knob: true })
  const rest = { lever: lever.quaternion.clone(), exit: exit.quaternion.clone(), knob: knob.quaternion.clone() }
  const xAxis = new T.Vector3(1, 0, 0), yAxis = new T.Vector3(0, 1, 0)
  const grab = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 1.9), new T.MeshBasicMaterial({ visible: false })); grab.position.y = 0.7; lever.add(grab); grab.userData.action = { lever: true, drag: true }; hot.push(grab)

  const tokens = letters.map((letter, i) => {
    const object = new T.Group(), slot = get(body, `Slot_${letter}`)
    object.add(shadows(get(props, `Token_${letter}`).clone())); object.children[0].position.set(0, 0, 0)
    group.add(object); mark(object, { token: letter })
    body.updateWorldMatrix(true, true)
    const home = { at: slot.getWorldPosition(new T.Vector3()), turn: slot.getWorldQuaternion(new T.Quaternion()) }
    const out = { at: new T.Vector3(-1.2 + i * 0.78, 0.2, 1.62 + (i % 2) * 0.1), turn: new T.Quaternion().setFromEuler(new T.Euler(0.95, (i - 1.5) * -0.12, (i % 2 ? 0.16 : -0.12), 'YXZ')) }
    return { letter, object, home, out, t: 0, goal: 0, lift: 0 }
  })

  const prizes = { won: get(props, 'Trophy'), unproven: get(props, 'Clover'), luck: get(props, 'Clover'), behind: get(props, 'Snail') }
  const prize = new T.Group(); prize.position.set(-2.75, 0, 1.0); group.add(prize)

  // ---- state
  let state, result, balls = [], clock = -1, speed = 1, landed = 0, passed = 0, draining = 0, pulled = 0, pullSpeed = 0, held = null, flagX = [0, 0], zoneX = 1, exitTurn = [0, 0], knobTurn = [0, 0], prizeSize = [0, 0], prizeGoal = 0, shown = '', done = true, blink = 0
  const kick = (x, wide) => (x - 0.5) * wide

  function lay(p) {
    const next = random(11), filled = Array(bins).fill(0)
    balls = p.list.map((m, i) => {
      const n = filled[m.bin]++, goalX = left + (m.bin + 0.5) * cell, start = (i + next() * 0.7) / marbles * pour
      // A walk through the pegs that ends in the marble's own bin.
      const path = [[kick(next(), 0.2), top + 0.12]], from = path[0][0]
      for (let r = 0; r < rows; r++) {
        const share = (r + 1) / (rows + 1), aim = mix(from, goalX, share) + kick(next(), cell * 2.2 * (1 - share)), shift = r % 2 ? half : 0
        const x = clamp(left + Math.round((aim - left - shift) / cell) * cell + shift, left + size, -left - size)
        path.push([x + kick(next(), 0.03), firstRow - r * rowGap + size + 0.02])
      }
      path.push([goalX + kick(next(), 0.04), dividerTop + 0.02])
      const row = Math.floor(n / 2), side = n % 2 ? 1 : -1, r0 = size * scale
      return { ...m, start, path, x: goalX + side * (half - 0.009 - r0) * 0.98, y: floor + r0 + row * r0 * 1.92, z: plane + kick(next(), 0.035), spin: next() * 6 }
    })
  }

  /** Where a marble is `t` seconds after it left the funnel. */
  function place(b, t) {
    const step = fall * 0.62 / (rows + 1), k = t / step, i = Math.floor(k)
    if (i < b.path.length - 1) {
      const f = k - i, [x0, y0] = b.path[i], [x1, y1] = b.path[i + 1], hop = i ? 0.055 : 0
      return at.set(mix(x0, x1, f), mix(y0, y1, f * f) + hop * 4 * f * (1 - f), b.z)
    }
    const s = t - step * (b.path.length - 1), [x0, y0] = b.path.at(-1), long = Math.sqrt(2 * (y0 - b.y) / 14)
    if (s < long) return at.set(mix(x0, b.x, clamp(s / long * 1.3)), y0 - 7 * s * s, b.z)
    const u = (s - long) / 0.22
    return at.set(b.x, b.y + (u < 1 ? 0.045 * 4 * u * (1 - u) : 0), b.z)
  }

  function say(big, small = '') { if (shown !== big + small) { shown = big + small; words.paint(big, small) } }
  const idle = () => say('Skill or luck?', 'Pull the lever to find out')
  function finish() {
    done = true
    say({ won: 'It passed!', unproven: 'Unproven lately', luck: 'Could be luck', behind: 'Behind the market' }[result.verdict], result.verdict === 'behind' ? 'Doing nothing made more money' : `Luck did as well ${result.chance < 0.01 ? 'less than 1' : Math.round(result.chance * 100)}% of the time`)
    prize.clear(); prize.add(shadows(prizes[result.verdict].clone())); prize.children[0].position.set(0, 0, 0); prizeGoal = 1
    on.done?.()
  }

  const api = {
    group, hot, view: { look: [-0.12, 2.95, 0.2], tall: 7.1, wide: 6.6, yaw: 0.2, pitch: 0.13 },
    press({ action }) { if (!action.lever) on.press(action) },
    over(hit) { const letter = hit?.action.token; for (const t of tokens) t.lift = t.letter === letter ? 1 : 0 },
    drag(phase, { action }, { dy, tap }) {
      if (!action.lever) return
      if (phase !== 'end') { held = clamp(dy / 130, 0, 1.1); return }
      held = null; if (tap || pulled > 0.7) on.pull()
    },
    /** Shows another strategy. `how`: 'wait' empties the machine, 'play' drops the marbles, 'still' shows the end. */
    set(next, luck, r, how) {
      result = r; state = { ...next, plan: plan(luck, r.score, r.chance) }
      for (const t of tokens) t.goal = next.mix.includes(t.letter) ? 1 : 0
      if (how === 'still') { for (const t of tokens) t.t = t.goal; lay(state.plan); clock = 1e3; landed = -1; finish(); flagX = [state.plan.flag, 0]; prizeSize = [1, 0]; return }
      prizeGoal = 0
      if (how === 'play') return api.play()
      if (clock > 0) draining = 1e-3
      done = true; idle()
    },
    play(quick) { lay(state.plan); draining = 0; clock = 0; speed = quick ? 1.6 : 1; landed = passed = 0; done = false; prizeGoal = 0; pullSpeed = Math.max(pullSpeed, 9) },
    update(dt, time, { real }) {
      // lever
      if (held !== null) { pulled = ease(pulled, held, 24, dt); pullSpeed = 0 } else [pulled, pullSpeed] = spring(pulled, pullSpeed, 0, dt, 130, 11)
      lever.quaternion.copy(rest.lever).multiply(turn.setFromAxisAngle(xAxis, clamp(pulled, -0.12, 1.1)))
      exitTurn = spring(...exitTurn, state.exit ? 1 : 0, dt, 260, 18); exit.quaternion.copy(rest.exit).multiply(turn.setFromAxisAngle(xAxis, exitTurn[0] * 0.9 - 0.45))
      knobTurn = spring(...knobTurn, { real: 0, modern: 1, low: 2 }[state.costs], dt, 200, 17); knob.quaternion.copy(rest.knob).multiply(turn.setFromAxisAngle(yAxis, 1.1 - knobTurn[0] * 1.1))

      // tokens jump between the floor and their sockets
      for (const t of tokens) {
        t.t = t.goal > t.t ? Math.min(t.goal, t.t + dt / 0.55) : Math.max(t.goal, t.t - dt / 0.55)
        const k = smooth(t.t), hop = Math.sin(Math.PI * k) * 1.1
        t.object.position.lerpVectors(t.out.at, t.home.at, k); t.object.position.y += hop + (t.up = ease(t.up ?? 0, t.lift, 14, dt)) * 0.09
        t.object.quaternion.slerpQuaternions(t.out.turn, t.home.turn, k)
        if (k > 0 && k < 1) t.object.quaternion.multiply(turn.setFromAxisAngle(xAxis, k * Math.PI * 2))
      }

      // flag and tinted zone
      flagX = spring(...flagX, state.plan.flag, dt, 60, 13)
      flag.position.x = left + clamp(flagX[0], 0.06, bins - 0.06) * cell; flag.rotation.y = Math.sin(time * 1.7) * 0.12
      if (flag.children[0]) flag.children[0].scale.x = flagX[0] > bins * 0.8 ? -1 : 1
      zone.position.x = flag.position.x; zone.scale.x = -left - flag.position.x

      // marbles
      if (clock >= 0) {
        if (draining) { draining += real; if (draining > 0.7) { clock = -1; draining = 0 } } else if (clock < 100) clock += real * speed
        landed = passed = 0
        for (let i = 0; i < marbles; i++) {
          const b = balls[i], t = clock - b.start
          if (clock < 0 || !b || t < 0) { ball.setMatrixAt(i, matrix.makeScale(0, 0, 0)); continue }
          place(b, t); const home = t > fall
          if (home) { landed++; if (b.beat) passed++ }
          if (draining) at.y -= 9 * draining * draining + (b.y - floor) * 0.2 * draining
          ball.setMatrixAt(i, matrix.compose(at, turn.setFromAxisAngle(yAxis, b.spin), at.y < floor - 0.1 ? grow.setScalar(0) : grow.setScalar(1)))
          ball.setColorAt(i, b.beat ? tint.lerpColors(plain, hit, smooth((t - fall * 0.62) / 0.3)) : plain)
        }
        ball.instanceMatrix.needsUpdate = true; if (ball.instanceColor) ball.instanceColor.needsUpdate = true
        if (!done) {
          if (landed) say(`${passed} of ${landed}`, 'lucky replays did at least as well as you')
          if (landed === marbles) finish()
        }
      } else if (ball.count) for (let i = 0; i < marbles; i++) { ball.setMatrixAt(i, matrix.makeScale(0, 0, 0)); if (!i) ball.instanceMatrix.needsUpdate = true }

      prizeSize = spring(...prizeSize, prizeGoal, dt, 190, 13); const s = Math.max(0.0001, prizeSize[0]); prize.scale.setScalar(s * 1.25); prize.visible = s > 0.01
      prize.rotation.y = 0.35 + Math.sin(time * 0.8) * 0.12
      blink += dt * (done ? 1.4 : 9)
      lamps.forEach((lamp, i) => { lamp.material.emissiveIntensity = (done ? 0.7 + 0.5 * Math.sin(blink + i * 0.7) : (Math.floor(blink) + i) % 3 ? 0.25 : 2.6) })
    },
    busy: () => !done || draining > 0
  }
  idle()
  return api
}
