// The answer: four fairground drop towers on one stage. The height is the return a year (one light = one point),
// the fall is the worst drop, as a share of that height. The striped gap is what the fall took.
import { T, backOut, clamp, colours, ease, enamel, mix, model, random, sign, smooth, spring } from './kit.js'

const unit = 0.36, deck = 0.52, zero = 0.875, gap = 1.6, room = 1.36, cap = 1.2   // height of one point a year; floors; distance of the towers; space for car and hat; top of the hat
const gravity = 9.5, holdTime = 0.95, big = 1.12, front = 0.46, seat = 0.2 * big
const people = ['#ffbe2e', '#2f9e6e', '#7c8cf8', '#ff5a08'], hats = ['#ffffff', '#ff5a08', '#ffbe2e', '#7c8cf8']
const wide = { look: [0, 4.06, 0.2], tall: 8.9, wide: 7.35, yaw: 0.2, pitch: 0.045 }
const narrow = { look: [0, 4.1, 0.2], tall: 8.8, wide: 7, yaw: 0.1, pitch: 0.05 }

/** What the metal reflects: bright soft boxes next to dark cloth, so that brass and chrome show bands. */
function bands() {
  const art = sign(1024, 512, (c, w, h) => {
    const sky = c.createLinearGradient(0, 0, 0, h)
    for (const [at, colour] of [[0, '#c9e6f6'], [0.3, '#86b9d8'], [0.47, '#7d8a92'], [0.52, '#1d1b20'], [0.66, '#34363f'], [1, '#8fb3c8']]) sky.addColorStop(at, colour)
    c.fillStyle = sky; c.fillRect(0, 0, w, h)
    const lamp = (u, v, wide, tall, colour, soft) => { c.filter = `blur(${soft}px)`; c.fillStyle = colour; for (const k of [-1, 0, 1]) c.fillRect((u + k) * w - wide / 2, v * h - tall / 2, wide, tall) }
    lamp(0.70, 0.36, 60, 330, '#17151a', 12); lamp(0.98, 0.4, 70, 330, '#17151a', 14); lamp(0.47, 0.42, 60, 300, '#17151a', 12)
    lamp(0.84, 0.3, 130, 150, '#fffaf0', 9); lamp(0.585, 0.38, 46, 300, '#ffffff', 6); lamp(0.12, 0.36, 60, 260, '#fff1dc', 8); lamp(0.33, 0.25, 160, 60, '#ffffff', 9)
    c.filter = 'none'
  })
  art.paint(); art.texture.mapping = 303 // EquirectangularReflectionMapping
  return art.texture
}
const fit = (c, words, x, y, px, space, colour) => { c.fillStyle = colour; do c.font = `600 ${px}px Outfit, sans-serif`; while (c.measureText(words).width > space && (px -= 2) > 12); c.fillText(words, x, y) }

export async function answer(ways, on) {
  const kit = await model('answer'); kit.updateMatrixWorld(true)
  const group = new T.Group(), count = ways.length, seen = bands()
  const paint = enamel('#ffffff', { vertexColors: true, roughness: 0.3 }), shine = new T.MeshStandardMaterial({ color: '#ffffff', metalness: 1, vertexColors: true, roughness: 0.17, envMap: seen, envMapIntensity: 1.75 })
  const dummy = new T.Object3D(), tint = new T.Color()

  // ---- the model: stored small, so turn it back into plain numbers once
  const shape = name => {
    const node = kit.getObjectByName(name), list = node.isMesh ? [node] : node.children
    return list.map(m => {
      const g = new T.BufferGeometry(), from = m.geometry.attributes, v = new T.Vector3(), n = from.position.count, spot = new Float32Array(n * 3), side = new Float32Array(n * 3), tone = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) {
        v.fromBufferAttribute(from.position, i).applyMatrix4(m.matrixWorld).toArray(spot, i * 3); v.fromBufferAttribute(from.normal, i).normalize().toArray(side, i * 3)
        v.fromBufferAttribute(from.color, i); tone.set([v.x * v.x, v.y * v.y, v.z * v.z], i * 3) // colours are stored as square roots
      }
      g.setAttribute('position', new T.BufferAttribute(spot, 3)); g.setAttribute('normal', new T.BufferAttribute(side, 3)); g.setAttribute('color', new T.BufferAttribute(tone, 3)); g.setIndex(m.geometry.index)
      return { g, metal: /metal/i.test(m.material.name) }
    })
  }
  const single = (name, parent = group) => { const o = new T.Group(); parent.add(o); for (const { g, metal: m } of shape(name)) { const x = new T.Mesh(g, m ? shine : paint); x.castShadow = x.receiveShadow = true; o.add(x) } return o }
  /** The same thing many times. put(i, …) moves one of them. */
  const many = (name, n, { cast = true } = {}) => {
    const list = shape(name).map(({ g, metal: m }) => { const x = new T.InstancedMesh(g, m ? shine : paint, n); x.castShadow = cast; x.receiveShadow = true; x.frustumCulled = false; group.add(x); return x })
    return { list, put(i, matrix) { for (const x of list) { x.setMatrixAt(i, matrix); x.instanceMatrix.needsUpdate = true } }, colour(i, c) { for (const x of list) x.setColorAt(i, tint.set(c)) } }
  }
  const place = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => { dummy.position.set(x, y, z); dummy.rotation.set(rx, ry, rz); dummy.scale.set(sx, sy, sz); dummy.updateMatrix(); return dummy.matrix }

  const rim = new T.DirectionalLight('#ffd6a1', 1.1); rim.position.set(9, 8, -7); group.add(rim) // only for a world without one. Removed, not hidden: a hidden light makes every shader compile twice

  // ---- what stands still
  single('Stage')
  const rides = ways.map((w, i) => ({ i, x: (i - (count - 1) / 2) * gap, top: w.perYear * unit, goal: w.perYear * unit * (1 + w.drop / 100), h: 0, v: 0, mode: 'wait', clock: 0, arms: 0, tag: [0, 0], hat: 0, hatSpeed: 0, hatTurn: 0, squash: [1, 0], button: [0, 0], over: 0, wave: 0, shown: -1 }))
  const foot = many('Foot', count), mast = many('Mast', count), head = many('Head', count), socket = many('Socket', count), button = many('Button', count)
  for (const r of rides) {
    foot.put(r.i, place(r.x, deck, 0)); mast.put(r.i, place(r.x, deck + 0.34, 0, 0, 0, 0, 1, zero - deck - 0.34 + r.top + room + 0.1, 1))
    r.head = zero + r.top + room + 0.3; head.put(r.i, place(r.x, r.head, 0)); socket.put(r.i, place(r.x, deck, 0.98))
  }
  const icons = ['Globe', 'Umbrella', 'Balloons', 'Sock'].map((name, i) => { const o = single(name); o.position.set(rides[i].x, rides[i].head + 0.36, 0); return o })
  icons.push(...[['Globe_Stand', 0], ['Sock_Pole', 3]].map(([name, i]) => { const o = single(name); o.position.set(rides[i].x, rides[i].head + 0.36, 0); return o }))

  // The return a year on each head, and a short name at each foot: one picture for all.
  const names = ['Whole market', 'Part cash', 'Borrow', 'Hold less']
  const plates = sign(1024, 1024, (c, w) => {
    c.textAlign = 'center'; c.textBaseline = 'middle'
    ways.forEach((way, i) => { const x = i % 2 * w / 2 + w / 4, y = Math.floor(i / 2) * 256; fit(c, `${way.perYear.toFixed(1)}%`, x, y + 118, 190, 470, '#ffffff'); fit(c, names[i], x, 512 + y + 70, 92, 480, '#ffffff') })
  }); plates.paint()
  const cut = (g, i, y, tall) => { const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, (i % 2 + uv.getX(k)) / 2, 1 - (y + Math.floor(i / 2) * 256 + (1 - uv.getY(k)) * tall) / 1024); return g }
  const words = T.mergeGeometries(rides.flatMap(r => [cut(new T.PlaneGeometry(1.16, 0.52), r.i, 0, 229).translate(r.x, r.head, 0.296), cut(new T.PlaneGeometry(1.0, 0.27), r.i, 512, 138).translate(r.x, deck + 0.17, 0.426)]))
  group.add(new T.Mesh(words, new T.MeshBasicMaterial({ map: plates.texture, transparent: true, toneMapped: false })))

  // Lamps round the heads, and one light in the track for every point of return a year.
  const ringAt = []; { const a = 0.585, b = 0.215, r = 0.12; for (let k = 0; k < 14; k++) { const s = k / 14, p = 2 * (2 * a + 2 * b) * s; let x, y; if (p < 2 * a) { x = -a + p; y = b } else if (p < 2 * a + 2 * b) { x = a; y = b - (p - 2 * a) } else if (p < 4 * a + 2 * b) { x = a - (p - 2 * a - 2 * b); y = -b } else { x = -a; y = -b + (p - 4 * a - 2 * b) } ringAt.push([x, y]) } }
  const bulbGlow = { value: 0.2 }, bulbPaint = () => { const m = enamel('#ffffff', { roughness: 0.25 }); m.onBeforeCompile = s => { s.uniforms.bulbGlow = bulbGlow; s.fragmentShader = 'uniform float bulbGlow;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * bulbGlow;') }; return m }
  const lampShape = new T.SphereGeometry(1, 14, 8), marks = rides.flatMap(r => Array.from({ length: Math.floor(ways[r.i].perYear) }, (_, k) => ({ r, y: (k + 1) * unit })))
  const lights = new T.InstancedMesh(lampShape, bulbPaint(), marks.length); lights.frustumCulled = false; group.add(lights)
  marks.forEach((m, k) => { lights.setMatrixAt(k, place(m.r.x, zero + m.y - unit / 2, 0.165, 0, 0, 0, 0.066, 0.066, 0.05)); lights.setColorAt(k, tint.set('#2c4d74')) })

  // The gap: striped where the money was.
  const stripes = sign(128, 128, (c, w) => { c.fillStyle = '#ff5a08'; c.fillRect(0, 0, w, w); c.fillStyle = '#fff6e8'; for (const x of [-w, 0, w]) { c.beginPath(); c.moveTo(x, w); c.lineTo(x + w / 2, w); c.lineTo(x + w * 1.5, 0); c.lineTo(x + w, 0); c.fill() } }); stripes.paint(); stripes.texture.wrapS = stripes.texture.wrapT = T.RepeatWrapping
  const tape = new T.MeshStandardMaterial({ map: stripes.texture, roughness: 0.55 }), wideTape = 0.45
  const tagArt = sign(512, 1024, (c, w, h, list) => { c.textAlign = 'center'; c.textBaseline = 'middle'; list.forEach((x, i) => { c.fillStyle = '#fffaf0'; c.fillRect(0, i * 256, w, 256); fit(c, x, w / 2, i * 256 + 139, 186, w - 70, '#b03400') }) })
  const tagPaint = enamel('#ffffff', { map: tagArt.texture, roughness: 0.6, clearcoat: 0.25 }), tagShape = new T.RoundedBoxGeometry(1.14, 0.5, 0.09, 4, 0.044)
  for (const r of rides) {
    r.gone = new T.Mesh(new T.PlaneGeometry(wideTape, 1), tape); r.gone.position.set(r.x, 0, 0.156); r.gone.receiveShadow = true; r.gone.visible = false; group.add(r.gone)
    const g = tagShape.clone(), uv = g.attributes.uv, p = g.attributes.position, n = g.attributes.normal
    for (let k = 0; k < uv.count; k++) { const flat = n.getZ(k) > 0.5; uv.setXY(k, flat ? p.getX(k) / 1.14 + 0.5 : 0.01, 1 - (r.i + 0.5) / 4 + (flat ? p.getY(k) / 2.28 : 0)) }
    r.sign = new T.Mesh(g, tagPaint); r.sign.castShadow = r.sign.receiveShadow = true; r.sign.visible = false; group.add(r.sign)
  }
  const tagWords = ways.map(() => ''); let tagDirty = true
  const say = (i, share) => { const t = `−${Math.round(-ways[i].drop * share)}%`; if (t !== tagWords[i]) { tagWords[i] = t; tagDirty = true } }

  // ---- cars and people. The first four ride, the others watch.
  const dice = random(9), crowd = [[-3.22, 0.2], [-1.44, 0.92], [0.18, 0.98], [1.77, 0.92], [3.24, 0.1]].map(([x, z], i) => ({ x, z, size: 0.7 + dice() * 0.12, turn: Math.PI + [-1.2, 0.9, -0.9, -0.95, 1.2][i], hop: 0, speed: 0, wait: dice() * 0.22, hat: i !== 3 }))
  const all = count + crowd.length
  const car = many('Car', count), shirt = many('Shirt', all), face = many('Face', all), smile = many('Smile', count, { cast: false }), shout = many('Shout', count, { cast: false }), arm = many('Arm', all * 2), hat = many('Hat', all)
  for (let i = 0; i < all; i++) { const c = people[(i * 3 + (i > 3 ? 1 : 0)) % 4]; shirt.colour(i, c); arm.colour(i * 2, c); arm.colour(i * 2 + 1, c); hat.colour(i, hats[(i + (i > 3 ? 1 : 0)) % 4]) }

  // Soft shadows where things touch.
  const halo = sign(128, 128, (c, w) => { const g = c.createRadialGradient(w / 2, w / 2, w * 0.1, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(4,30,58,.62)'); g.addColorStop(0.5, 'rgba(4,30,58,.3)'); g.addColorStop(1, 'rgba(4,30,58,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w) }); halo.paint()
  const soft = new T.MeshBasicMaterial({ map: halo.texture, transparent: true, depthWrite: false, toneMapped: false }), floorShade = new T.Mesh(new T.PlaneGeometry(8.6, 4.2).rotateX(-Math.PI / 2), soft); floorShade.position.set(0, 0.008, 0.1); group.add(floorShade)
  const spots = new T.InstancedMesh(new T.PlaneGeometry(1, 1), soft, all + count * 2); spots.frustumCulled = false; group.add(spots)
  crowd.forEach((p, i) => spots.setMatrixAt(count + i, place(p.x, deck + 0.012, p.z, -Math.PI / 2, 0, 0, 0.62, 0.62, 1)))
  rides.forEach(r => spots.setMatrixAt(all + r.i, place(r.x, deck + 0.012, 0.98, -Math.PI / 2, 0, 0, 0.8, 0.8, 1)))

  const hot = rides.map(r => { const tall = r.top + room + 2.2, m = new T.Mesh(new T.BoxGeometry(gap * 0.98, tall, 1.9), new T.MeshBasicMaterial({ visible: false })); m.position.set(r.x, deck + tall / 2, 0.3); m.userData.action = { ride: r.i }; group.add(m); return m })

  const gone = new T.Matrix4().makeScale(0, 0, 0), sad = new T.Matrix4(), frown = new T.Matrix4().makeRotationZ(Math.PI).setPosition(0, 0.9, 0) // the smile, turned round the middle of the mouth

  // ---- state
  let chosen = 0, running = 0, began = false, night = false, shake = 0, shakeAge = 9, follow = 0, followY = 0
  const view = { ...wide, look: [...wide.look], swing: 0.8, fov: 26 }
  const lampColours = { off: new T.Color('#35557c'), on: new T.Color('#ffe9b8'), dim: new T.Color('#a87b3f') }, shade = new T.Color()
  const bulbs = new T.InstancedMesh(lampShape, bulbPaint(), count * ringAt.length); bulbs.frustumCulled = false; group.add(bulbs); lights.userData.glow = bulbs.userData.glow = () => night ? 1.5 : 0.8
  rides.forEach(r => ringAt.forEach(([x, y], k) => { bulbs.setMatrixAt(r.i * ringAt.length + k, place(r.x + x, r.head + y, 0.3, 0, 0, 0, 0.042, 0.042, 0.04)); bulbs.setColorAt(r.i * ringAt.length + k, tint.set('#ffe9b8')) }))

  const land = r => {
    const last = --running <= 0; if (last) running = 0
    r.mode = 'down'; r.clock = 0; say(r.i, 1); on.fell(r.i, last)
  }
  const api = {
    group, view, hot,
    falling: () => running > 0,
    choose(i) { chosen = i },
    start(still) { began = true; for (const r of rides) if (r.mode === 'wait') { r.mode = still ? 'ready' : 'climb'; r.clock = -r.i * 0.16; r.from = 0; if (still) r.h = r.top } },
    /** Takes the drop in one or more rides. A car that is already down goes up first. */
    drop(list, still) {
      if (!began) this.start(still)
      running = list.length
      for (const i of list) {
        const r = rides[i]; r.button[1] = -9
        if (still) { r.h = r.goal; r.tag = [1, 0]; land(r); continue }
        r.next = true
        if (r.mode === 'down') { r.mode = 'climb'; r.clock = 0; r.from = r.h; r.quick = true }
        if (r.mode === 'ready') { r.mode = 'hold'; r.clock = 0 }
      }
    },
    over(hit) { for (const r of rides) r.over = hit?.action.ride === r.i && !running ? 1 : 0 },
    press({ action }) { on.press(action.ride) },
    night(yes) { night = yes; if (api.rim) rim.removeFromParent(); if (yes) { api.sun.intensity = 1.3; api.scene.environmentIntensity = 0.95; api.sun.color.set('#ffe0b8') } else api.sun.color.set('#fff0d8'); api.sun.position.set(-3.4, 18, 9.5); bulbGlow.value = yes ? 1.1 : 0.55; shine.envMapIntensity = yes ? 1.2 : 1.75; tape.emissive.set(yes ? '#ffffff' : '#000000'); tape.emissiveMap = yes ? stripes.texture : null; tape.emissiveIntensity = 0.25; tape.needsUpdate = true },
    busy: () => running > 0 || rides.some(r => r.mode === 'climb'),
    update(dt, time, { real, still }) {
      const box = api.stage.getBoundingClientRect(), base = box.width < 620 ? narrow : wide
      for (const r of rides) {
        // ---- the car
        r.clock += dt
        if (r.mode === 'climb') {
          const long = r.quick ? 1.0 : 1.1 + r.top * 0.2, t = clamp(r.clock / long), step = smooth(t) * (r.top - r.from), notch = unit / 2, done = Math.floor(step / notch)
          r.h = r.from + (t < 1 ? mix(step, (done + smooth((step / notch - done) * 1.6)) * notch, 0.45) : r.top - r.from) // climbs notch by notch
          if (t >= 1) { r.h = r.top; r.quick = false; r.mode = r.next ? 'hold' : 'ready'; r.clock = 0 }
        }
        if (r.mode === 'hold') {
          const t = r.clock; r.h = r.top + 0.035 * smooth(t / 0.3) + (t > 0.35 ? Math.sin(t * 60) * 0.006 : 0)
          if (t > holdTime) { r.mode = 'fall'; r.clock = 0; r.v = 0; r.next = false; r.hat = 0; r.hatSpeed = 0 }
        }
        if (r.mode === 'fall') {
          for (let left = real; left > 0; left -= 1 / 120) { const s = Math.min(left, 1 / 120); r.v -= gravity * s; r.h += r.v * s }
          r.hit = -r.v
          if (r.h <= r.goal) { r.h = r.goal; r.v *= 0.42; r.squash[1] = -r.hit * 1.9; if (r.i === chosen || running > 1) { shake = r.hit * 0.011; shakeAge = 0 } for (const p of crowd) p.start = p.wait + 0.05; land(r) } else { on.falling(r.i, (r.top - r.h) / (r.top - r.goal)) }
        }
        if (r.mode === 'down' && !still) [r.h, r.v] = spring(r.h, r.v, r.goal, dt, 260, 13)
        if (r.mode === 'down' && still) r.h = r.goal
        const falling = r.mode === 'fall', tense = r.mode === 'hold' ? smooth((r.clock - 0.25) / 0.4) : falling ? 1 : r.mode === 'down' && r.clock < 0.7 && !still ? 1 - smooth((r.clock - 0.25) / 0.45) : 0
        r.arms = still ? 0 : ease(r.arms, falling ? 1 : tense * 0.75, falling ? 16 : 9, dt)
        r.squash = still ? [1, 0] : spring(...r.squash, 1, dt, 300, 14)
        r.wave = ease(r.wave, r.i === chosen && r.mode === 'ready' && !still ? 1 : 0, 5, dt)

        const y = zero + r.h, bob = r.mode === 'ready' && !still ? Math.sin(time * 1.7 + r.i) * 0.008 : 0
        car.put(r.i, place(r.x, y + bob, front - 0.42 * big, 0, 0, 0, big)); spots.setMatrixAt(r.i, place(r.x, y + 0.36, 0.224, 0, 0, 0, 0.8, 1.5, 1))

        // ---- its rider
        const sy = clamp(r.squash[0], 0.6, 1.25), sx = 1 + (1 - sy) * 0.5, up = y + bob + seat, tip = falling ? -0.16 : tense * 0.22 - r.wave * 0.05, sway = Math.sin(time * 1.3 + r.i * 2) * 0.03 * (still ? 0 : 1), nod = r.i === chosen && r.wave > 0.1 ? 0.12 : 0
        shirt.put(r.i, place(r.x, up, front, 0, 0, sway, sx * big, sy * big, sx * big)); const fy = up + 0.5 * big * (sy - 1)
        const looks = place(r.x, fy + 0.02, front, tip * 0.6, nod + sway, sway * 1.4, big); face.put(r.i, looks)
        const open = still ? 0 : r.arms > 0.35 ? 1 : 0; smile.put(r.i, open ? gone : r.mode === 'down' && ways[r.i].drop < -20 ? sad.multiplyMatrices(looks, frown) : looks); shout.put(r.i, open ? place(r.x, fy + 0.02 - 0.45 * big * (falling ? 0.25 : -0.2), front, tip * 0.6, nod + sway, sway * 1.4, big, big * (falling ? 1.25 : 0.8), big) : gone)
        for (const s of [-1, 1]) {
          const w = s > 0 ? r.wave : 0, a = r.arms, lift = Math.max(a, w), jig = falling ? Math.sin(time * 34 + s) * 0.12 : w ? Math.sin(time * 7) * 0.3 * w : 0
          arm.put(r.i * 2 + (s > 0 ? 1 : 0), place(r.x + s * 0.155 * sx * big, up + 0.27 * sy * big, front + 0.02, mix(-1.02, -2.75, lift), 0, s * mix(0.12, 0.8, lift) + jig, big * (1 + 0.25 * lift)))
        }
        // The hat falls slower than its owner, and lands on the head again.
        if (falling || r.hat > 0.001) {
          const h = up + r.hat; if (falling && r.hatAt === undefined) { r.hatAt = up; r.hatSpeed = 0.9 }
          if (r.hatAt !== undefined) { r.hatSpeed += (-gravity * 0.62 - r.hatSpeed * 1.1) * dt; r.hatAt += r.hatSpeed * dt; r.hat = Math.max(0, r.hatAt - up); r.hatTurn += dt * 5; if (!falling && r.hat <= 0) { r.hat = 0; r.hatAt = undefined; r.squash[1] -= 0.8 } }
        } else { r.hatTurn = ease(r.hatTurn % (Math.PI * 2), 0, 8, dt); r.hatAt = undefined }
        const air = clamp(r.hat / 0.25); hat.put(r.i, place(r.x, fy + 0.65 * big + r.hat, front - 0.03, -0.16 + tip * 0.6 + Math.sin(r.hatTurn * 1.7) * 0.4 * air, r.hatTurn, sway * 1.4 + Math.cos(r.hatTurn * 2.1) * 0.35 * air, big))

        // ---- the gap and its number
        const lost = r.mode === 'fall' || r.mode === 'down' || r.quick, high = r.top - Math.min(r.h, r.top)
        r.gone.visible = !!lost && high > 0.02
        if (r.gone.visible) { r.gone.scale.y = high; r.gone.position.y = zero + cap + r.top - high / 2; const uv = r.gone.geometry.attributes.uv; uv.setY(0, high / wideTape); uv.setY(1, high / wideTape); uv.setY(2, 0); uv.setY(3, 0); uv.needsUpdate = true }
        const show = r.mode === 'down' && (still || r.clock > 0.32); // the number lands after the car, when the hat is out of the way
        r.tag = still ? [show ? 1 : 0, 0] : spring(...r.tag, show ? 1 : 0, dt, 260, 15); r.sign.visible = r.tag[0] > 0.02
        if (r.sign.visible) { const s = Math.max(0.01, r.tag[0]); r.sign.position.set(r.x, Math.max(zero + cap + r.top - high / 2, zero + cap + r.top - high + 0.33), 0.38); r.sign.scale.set(s, s, s) }

        // ---- the button and the lamps
        r.lean = ease(r.lean ?? 0, r.over, 12, dt); r.button = spring(...r.button, running && (r.next || r.mode === 'fall') ? -0.055 : 0, dt, 300, 18)
        button.put(r.i, place(r.x, deck + 0.02 + clamp(r.button[0], -0.07, 0.02) + r.lean * 0.02, 0.98))
        ringAt.forEach((_, k) => {
          const busy = r.mode === 'hold' ? (Math.sin(r.clock * 24) > 0 ? 1 : 0) : r.mode === 'climb' ? ((k + Math.floor(time * 14)) % 3 === 0 ? 1 : 0) : r.i === chosen ? (still ? 1 : 0.55 + 0.45 * Math.sin(time * 3.2 - k * 0.9)) : r.over ? 0.8 : 0
          bulbs.setColorAt(r.i * ringAt.length + k, shade.copy(lampColours.dim).lerp(lampColours.on, busy).multiplyScalar(busy > 0.5 ? 1.12 : night ? 0.7 : 1))
        })
      }
      marks.forEach((m, k) => { const burns = m.r.h >= m.y - 0.01, gone = !burns && m.r.gone.visible; lights.setColorAt(k, burns ? lampColours.on : lampColours.off); lights.setMatrixAt(k, place(m.r.x, zero + m.y - unit / 2, gone ? 0 : 0.165, 0, 0, 0, 0.066, 0.066, 0.05)) })
      lights.instanceMatrix.needsUpdate = lights.instanceColor.needsUpdate = bulbs.instanceColor.needsUpdate = spots.instanceMatrix.needsUpdate = true
      if (tagDirty) { tagArt.paint(tagWords); tagDirty = false }

      // ---- the crowd looks up, and jumps when a car stops
      crowd.forEach((p, i) => {
        if (p.start > 0 && !still) { p.start -= dt; if (p.start <= 0) p.speed = 1.5 }
        if (p.hop > 0 || p.speed > 0) { p.speed -= 8 * dt; p.hop += p.speed * dt; if (p.hop <= 0) p.hop = p.speed = 0 }
        const n = count + i, y = deck + p.hop, s = p.size, lean = Math.sin(time * 1.1 + i * 1.9) * (still ? 0 : 0.03), cheer = clamp(p.hop * 9), c = Math.cos(p.turn), z = Math.sin(p.turn)
        shirt.put(n, place(p.x, y, p.z, 0, p.turn, lean, s)); face.put(n, place(p.x, y + 0.02, p.z, -0.1, p.turn, lean, s))
        if (p.hat) hat.put(n, place(p.x, y + 0.645 * s, p.z, 0.02, p.turn, lean, s)); else hat.put(n, gone)
        for (const q of [0, 1]) { const o = (q ? 1 : -1) * 0.165 * s; arm.put(n * 2 + q, place(p.x + c * o, y + 0.28 * s, p.z - z * o, mix(0.1, -2.7, cheer), p.turn, (q ? 1 : -1) * mix(0.12, 0.4, cheer), s)) }
      })

      // ---- the signs on top move with their tower
      const calm = still ? 0 : 1, jolt = i => rides[i].mode === 'fall' ? 1 : rides[i].mode === 'down' ? Math.max(0, 1 - rides[i].clock / 1.6) : 0
      icons[0].rotation.y = calm * (Math.sin(time * 0.5) * 0.12)
      icons[1].rotation.set(0, time * 0.3 * calm, Math.sin(time * 26) * 0.05 * jolt(1) * calm)
      icons[2].rotation.z = calm * (Math.sin(time * 1.1) * 0.05 + Math.sin(time * 15) * 0.09 * jolt(2)); icons[2].rotation.y = calm * Math.sin(time * 0.7) * 0.2
      icons[3].rotation.y = -0.35 + calm * (Math.sin(time * 1.4) * 0.14 + Math.sin(time * 19) * 0.16 * jolt(3))

      // ---- the camera leans in for the drop, follows the car and shakes when it stops
      const r = rides[chosen], action = running === 1 && (r.mode === 'hold' || r.mode === 'fall') || (running === 0 && r.mode === 'down' && r.clock < 0.9 && follow > 0.05) ? 1 : 0
      follow = still ? 0 : ease(follow, action, action ? 3.2 : 1.8, dt); followY = ease(followY, zero + r.h + 0.6, 7, dt); shakeAge += dt
      const f = smooth(follow), jump = still ? 0 : Math.sin(shakeAge * 42) * Math.exp(-shakeAge * 6) * shake * 6
      for (const k of ['yaw', 'pitch']) view[k] = base[k]
      view.tall = base.tall * (1 - 0.05 * f); view.wide = base.wide * (1 - 0.05 * f); view.yaw -= (chosen - 1.5) * 0.03 * f
      view.look[0] = mix(base.look[0], base.look[0] - 0.06, f); view.look[1] = mix(base.look[1], mix(base.look[1], followY, 0.07), f) + jump; view.look[2] = base.look[2]
    }
  }
  return api
}
