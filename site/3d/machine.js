// The luck machine: tokens go in, the lever drops 125 marbles from the globe, the flag shows your strategy's real score.
import { T, clamp, colours, enamel, metal, mix, model, pill, random, shadows, sign, smooth, spring } from './kit.js'
import { globeOf } from './globe.js'
import { handle } from './hands.js'
import { bins, marbles, plan } from './luck.js'
import { sound } from './sound.js'
import { ticketOf } from './ticket.js'

const left = -1.6, floor = 1.5, top = 4.6, cell = 3.2 / bins, plane = 0.14, size = 0.06
const dividerTop = 3.02, rows = 7, rowGap = 0.185, firstRow = 4.36
const fall = 1.15, pour = 4.2

export async function machine(on) {
  const [whole, props] = await Promise.all([model('machine'), model('tokens')]), body = whole.clone() // a copy: other scenes use the model as it is
  const group = new T.Group(), rig = new T.Group(), get = (root, name) => root.getObjectByName(name)
  group.add(rig); rig.add(shadows(body)) // rig: all that rocks when the machine is shaken
  const board = new T.Group(); rig.add(board)

  // ---- pegs, dividers, marbles
  const pegs = [], half = cell / 2
  for (let r = 0; r < rows; r++) for (let i = 0; i <= bins; i++) {
    const x = left + i * cell + (r % 2 ? 0 : half)
    if (x > left + 0.03 && x < -left - 0.03) pegs.push([x, firstRow - r * rowGap])
  }
  const matrix = new T.Matrix4(), at = new T.Vector3(), turn = new T.Quaternion(), grow = new T.Vector3()
  const pegMesh = new T.InstancedMesh(new T.LatheGeometry([[0.02, 0], [0.02, 0.1], [0.034, 0.106], [0.037, 0.122], [0.033, 0.14], [0.02, 0.153], [0, 0.158]].map(p => new T.Vector2(...p)), 14).rotateX(Math.PI / 2), metal('#ffe2a0', { roughness: 0.3 }), pegs.length)
  pegs.forEach(([x, y], i) => pegMesh.setMatrixAt(i, matrix.makeTranslation(x, y, 0)))
  pegMesh.receiveShadow = true
  const wall = new T.InstancedMesh(new T.RoundedBoxGeometry(0.012, dividerTop - floor, 0.2, 2, 0.006), new T.MeshPhysicalMaterial({ color: '#cfe9f8', roughness: 0.12, transparent: true, opacity: 0.5 }), bins - 1)
  for (let i = 1; i < bins; i++) wall.setMatrixAt(i - 1, matrix.makeTranslation(left + i * cell, (dividerTop + floor) / 2, 0.12))
  wall.receiveShadow = true
  const ball = new T.InstancedMesh(new T.SphereGeometry(size, 24, 16), new T.MeshPhysicalMaterial({ roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.03 }), marbles)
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
  // One soft, curved reflection of the studio lamp in the upper left corner.
  const shine = sign(512, 512, c => { c.beginPath(); c.moveTo(0, 0); c.lineTo(390, 0); c.quadraticCurveTo(120, 110, 0, 420); c.closePath(); const g = c.createLinearGradient(0, 0, 210, 210); g.addColorStop(0, 'rgba(255,255,255,.26)'); g.addColorStop(1, 'rgba(255,255,255,.05)'); c.fillStyle = g; c.fill() })
  shine.paint()
  const streak = new T.Mesh(glass.geometry, new T.MeshBasicMaterial({ map: shine.texture, transparent: true, depthWrite: false, toneMapped: false }))
  streak.position.copy(glass.position).setZ(0.315); streak.renderOrder = 4; board.add(streak)

  // ---- the sign
  const words = sign(1300, 275, (c, w, h, big, small, number) => {
    c.fillStyle = colours.ink; c.fillRect(0, 0, w, h)
    if (number) { // one huge number, then what it means
      c.textBaseline = 'middle'; c.textAlign = 'left'; c.font = '600 232px Outfit, sans-serif'; const wide = c.measureText(number).width, room = w - wide - 150
      let px = 100; do c.font = `600 ${px}px Outfit, sans-serif`; while (Math.max(c.measureText(big).width, c.measureText(small).width * 0.74) > room && (px -= 2) > 40)
      const words = Math.max(c.measureText(big).width, 0), from = (w - wide - 44 - Math.max(words, c.measureText(small).width * 0.74)) / 2
      c.fillStyle = '#fff'; c.fillText(big, from + wide + 44, h * 0.35); c.font = `600 ${px * 0.74}px Outfit, sans-serif`; c.fillStyle = '#ffc49a'; c.fillText(small, from + wide + 44, h * 0.7)
      c.font = '600 232px Outfit, sans-serif'; c.fillStyle = '#ff8a3c'; return c.fillText(number, from, h * 0.55)
    }
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'
    let px = 166; do c.font = `600 ${px}px Outfit, sans-serif`; while (c.measureText(big).width > w - 110 && (px -= 4) > 40)
    c.fillText(big, w / 2, small ? h * 0.365 : h * 0.53)
    if (small) { c.fillStyle = '#ffb27d'; px = 74; do c.font = `600 ${px}px Outfit, sans-serif`; while (c.measureText(small).width > w - 90 && (px -= 2) > 24); c.fillText(small, w / 2, h * 0.8) }
  })
  const screen = get(body, 'Screen')
  screen.material = new T.MeshBasicMaterial({ map: words.texture, toneMapped: false }); words.texture.flipY = false
  const lamps = []
  for (let i = 1; i <= 9; i++) get(body, `Lamp_${i}`)?.traverse(o => { if (o.isMesh && o.material.name.startsWith('Lamp')) lamps.push(o) })
  for (const lamp of lamps) lamp.material = new T.MeshStandardMaterial({ color: '#fff1d6', emissive: '#ffb45e', emissiveIntensity: 0.2, roughness: 0.3, side: T.DoubleSide })

  // Each bulb throws warm light on the panel around it.
  const halo = sign(128, 128, c => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,190,110,.95)'); g.addColorStop(0.25, 'rgba(255,150,60,.42)'); g.addColorStop(1, 'rgba(255,120,30,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128) })
  halo.paint(); body.updateWorldMatrix(true, true)
  const mood = new T.Color('#ffb45e'), calmLamp = new T.Color('#ffb45e')
  const halos = lamps.map(lamp => { const m = new T.Mesh(new T.PlaneGeometry(0.62, 0.62), new T.MeshBasicMaterial({ map: halo.texture, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })); lamp.getWorldPosition(m.position); m.position.z += 0.075; m.renderOrder = 5; rig.add(m); return m })
  const inner = new T.PointLight('#ffe0b8', 5, 4.2, 1.6); inner.position.set(0, 4.35, 1.15); rig.add(inner)

  // Where the machine touches the floor.
  // The soft shadow of a big studio lamp, calculated in Blender. Small things get a blot that follows them.
  const picture = new Image(); picture.src = '/3d/floor.webp'; await picture.decode()
  const floorMap = new T.CanvasTexture(picture)
  const contact = new T.Mesh(new T.PlaneGeometry(12, 9).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#08365c', alphaMap: floorMap, opacity: 0.72, transparent: true, depthWrite: false, toneMapped: false })); contact.position.set(1.2, 0.012, -0.6);
  const blot = sign(128, 128, c => { const g = c.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, 'rgba(5,36,66,.34)'); g.addColorStop(0.4, 'rgba(5,36,66,.15)'); g.addColorStop(1, 'rgba(5,36,66,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128) })
  blot.paint()
  const under = (w, d) => { const m = new T.Mesh(new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: blot.texture, transparent: true, depthWrite: false, toneMapped: false })); m.position.y = 0.016; m.renderOrder = -1; group.add(m); return m }
  contact.renderOrder = -1 // the floor of the studio (post.js) now carries this shadow

  // ---- the glass globe that holds the marbles
  const { group: bowl, stock, nest } = globeOf(size); bowl.position.set(0, 6.2, 0.14); rig.add(bowl)

  // ---- labels
  const pick = pill(0.78, 0.23, '#fff', colours.ink); pick.paint('Your pick'); pick.mesh.position.set(0, 1.98, 0.02); board.add(pick.mesh)
  const less = pill(1.16, 0.24), more = pill(1.24, 0.24, '#fff', '#d14a00'); board.add(less.mesh, more.mesh); less.paint('Luck did worse'); more.paint('Luck did as well')

  // ---- things to press
  const view = { look: [-0.12, 3.14, 0.2], tall: 7.8, wide: 6.6, yaw: 0.2, pitch: 0.13, swing: -0.8 } // a negative swing: the machine looks at the pointer
  const yAxis = new T.Vector3(0, 1, 0), hands = handle({ group, rig, body, props, view, stock, nest, bowl, under, on, camera: () => api.camera })
  const ticket = ticketOf(); rig.add(ticket.group); hands.hot.push(...ticket.hot)

  const prizes = { won: get(props, 'Trophy'), unproven: get(props, 'Clover'), luck: get(props, 'Clover'), behind: get(props, 'Snail') }
  const prize = new T.Group(); prize.position.set(-2.75, 0, 1.0); group.add(prize)
  const prizeShade = under(1.7, 1.05)

  // ---- state
  let state, result, balls = [], clock = -1, speed = 1, landed = 0, passed = 0, draining = 0, flagX = [0, 0], prizeSize = [0, 0], prizeGoal = 0, shown = '', done = true, blink = 0, stored = 1, tried = false, drop = [0, 0], narrow = null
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
      const side = n % 2 ? 1 : -1, off = half - 0.007 - size, step = Math.sqrt(4 * size * size - 4 * off * off)
      return { ...m, start, path, x: goalX + side * off, y: floor + size + n * step, z: plane + kick(next(), 0.035), spin: next() * 6 }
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

  function say(big, small = '', number) { if (shown !== big + small) { shown = big + small; words.paint(big, small, number) } }
  const idle = () => say('Skill or luck?', 'Place your bet')
  const name = () => { less.mesh.userData.on = Math.round(clamp(result.chance) * 100) < 100 } // no side for marbles that cannot land there
  function finish() {
    done = true
    prize.clear(); prize.add(shadows(prizes[result.verdict].clone())); prize.children[0].position.set(0, 0, 0); prizeGoal = 1
    const p = clamp(result.chance), times = p > 0.99 ? 'over 99 times' : p < 0.01 ? 'less than once' : `${Math.round(p * 100)} times`
    if (result.verdict === 'behind') say('Behind the market', 'Doing nothing made more money'); else say({ won: 'It passed!', unproven: 'Unproven lately', luck: 'Could be luck' }[result.verdict], `Luck did as well ${times} in 100`)
    name()
    mood.set({ won: '#ffd34d', unproven: '#ffa63d', luck: '#ff8a3c', behind: '#7fb4ff' }[result.verdict])
    on.done?.()
  }

  const api = {
    group, ticket, hot: hands.hot, bare: hands.bare, floor: false, night(yes) { contact.material.color.set(yes ? '#01060d' : '#08365c'); contact.material.opacity = yes ? 0.8 : 0.72 }, view,
    press({ action }) { if (action.token || action.exit || action.knob) on.press(action) },
    over(hit) { ticket.over(!!hit?.action.ticket); hands.over(hit?.action.ticket ? null : hit) }, drag(phase, hit, info) { if (hit.action.ticket) ticket.drag(phase, info); else hands.drag(phase, hit, info) },
    /** Shows another strategy. `how`: 'wait' empties the machine, 'play' drops the marbles, 'still' shows the end. */
    set(next, luck, r, how) {
      state = { ...next, plan: plan(luck, r.score, r.chance) }
      hands.set(next, how); result = r; name()
      if (how === 'still') { lay(state.plan); clock = 1e3; landed = -1; stored = 0; tried = true; finish(); flagX = [state.plan.flag, 0]; drop = [1, 0]; prizeSize = [1, 0]; return }
      prizeGoal = 0
      if (how === 'play') return api.play()
      if (clock > 0) draining = 1e-3
      done = true; idle()
    },
    play(quick, bet) { tried = true; if (bet) say(`You say: ${bet}`, 'Let’s see…'); sound('lever'); lay(state.plan); draining = 0; clock = 0; speed = quick ? 1.6 : 1; landed = passed = 0; done = false; prizeGoal = 0; hands.swing() },
    update(dt, time, { real, still }) {
      if (narrow !== innerWidth < 901) { narrow = innerWidth < 901; api.view.wide = narrow ? 5.5 : 6.6; api.view.look[0] = narrow ? 0.12 : -0.12; prize.position.set(narrow ? -2.05 : -2.75, 0, narrow ? 2 : 1) }
      ticket.update(dt, time, still, real)
      hands.update(dt, time, { real, still, narrow, tried, quiet: done && !draining })

      // flag and tinted zone
      flagX = spring(...flagX, state.plan.flag, dt, 60, 13)
      flag.position.x = left + clamp(flagX[0], 0.06, bins - 0.06) * cell; flag.rotation.y = Math.sin(time * 1.7) * 0.12
      if (flag.children[0]) flag.children[0].scale.x = flagX[0] > bins * 0.8 ? -1 : 1
      zone.position.x = flag.position.x; zone.scale.x = -left - flag.position.x
      pick.mesh.position.set(clamp(flag.position.x, left + 0.4, -left - 0.4), 3.5, 0.33)
      drop = spring(...drop, done && !draining ? 1 : 0, dt, 90, 11) // both sides are named before the first pull too
      const y = 4.28 + (1 - drop[0]) * 0.8, side = (a, b) => clamp((a + b) / 2, left + 0.68, -left - 0.68); let lx = side(left, flag.position.x), rx = side(flag.position.x, -left)
      if (less.mesh.userData.on && rx - lx < 1.28) { if (flag.position.x > 0) lx = rx - 1.28; else rx = lx + 1.28 }
      less.mesh.position.set(lx, y, 0.33); more.mesh.position.set(rx, y, 0.33); less.mesh.visible = drop[0] > 0.02 && !!less.mesh.userData.on; more.mesh.visible = drop[0] > 0.02
      less.mesh.material.opacity = more.mesh.material.opacity = clamp(drop[0])

      // the globe: full before the pull, emptier with every marble that leaves
      let gone = 0; if (clock >= 0 && !draining) for (const b of balls) if (clock > b.start) gone++
      stored = clock >= 0 && !draining ? 1 - gone / marbles : Math.min(1, stored + real / 0.9)
      const count = Math.round(stored * marbles), { jump } = hands, stir = !done && gone < marbles ? 0.012 : 0
      stock.count = count; stock.visible = count > 0
      for (let i = 0; i < count; i++) { const [x, h, z] = nest[i]; const j = i * 3; stock.setMatrixAt(i, matrix.makeTranslation(x + Math.sin(time * 31 + i * 2.1) * stir + jump[j], h + Math.cos(time * 37 + i * 1.7) * stir + jump[j + 1], z + jump[j + 2])) }
      stock.instanceMatrix.needsUpdate = true

      // marbles
      if (clock >= 0) {
        if (draining) { draining += real; if (draining > 0.7) { clock = -1; draining = 0 } } else if (clock < 100) clock += real * speed
        landed = passed = 0
        for (let i = 0; i < marbles; i++) {
          const b = balls[i], t = clock - b.start
          if (clock < 0 || !b || t < 0) { ball.setMatrixAt(i, matrix.makeScale(0, 0, 0)); continue }
          place(b, t); const home = t > fall, step = Math.floor(t / (fall * 0.62 / (rows + 1)))
          if (!done && !draining && step !== b.step) { b.step = step; if (step > 0 && step <= rows) sound('peg', { pan: at.x / 2 }) }
          if (home && !b.rang) { b.rang = true; if (!done) sound('marble', { bin: b.bin, bins, beat: b.beat }) }
          if (home) { landed++; if (b.beat) passed++ }
          if (draining) at.y -= 9 * draining * draining + (b.y - floor) * 0.2 * draining
          ball.setMatrixAt(i, matrix.compose(at, turn.setFromAxisAngle(yAxis, b.spin), at.y < floor - 0.1 ? grow.setScalar(0) : grow.setScalar(1)))
          ball.setColorAt(i, b.beat ? tint.lerpColors(plain, hit, smooth((t - fall * 0.62) / 0.3)) : plain)
        }
        ball.instanceMatrix.needsUpdate = true; if (ball.instanceColor) ball.instanceColor.needsUpdate = true
        if (!done) {
          if (landed) say(`${passed} of ${landed}`, 'lucky replays did at least as well as you')
          if (landed === marbles) { finish(); sound('verdict', { kind: result.verdict }) }
        }
      } else if (ball.count) for (let i = 0; i < marbles; i++) { ball.setMatrixAt(i, matrix.makeScale(0, 0, 0)); if (!i) ball.instanceMatrix.needsUpdate = true }

      prizeSize = spring(...prizeSize, prizeGoal, dt, 190, 13); const s = Math.max(0.0001, prizeSize[0]); prize.scale.setScalar(s * 1.25); prize.visible = s > 0.01
      prizeShade.position.set(prize.position.x + 0.1, 0.014, prize.position.z - 0.05); prizeShade.material.opacity = clamp(s); prizeShade.visible = prize.visible
      prize.rotation.y = 0.35 + Math.sin(time * 0.8) * 0.12
      blink += dt * (done ? 1.4 : 9)
      lamps.forEach((lamp, i) => { lamp.material.emissive.copy(done && clock >= 0 && !draining ? mood : calmLamp); lamp.material.emissiveIntensity = (done ? 0.7 + 0.5 * Math.sin(blink + i * 0.7) : (Math.floor(blink) + i) % 3 ? 0.25 : 2.6); if (halos[i]) halos[i].material.opacity = clamp(lamp.material.emissiveIntensity * 0.45) })
    },
    busy: () => !done || draining > 0 || ticket.busy()
  }
  idle()
  return api
}
