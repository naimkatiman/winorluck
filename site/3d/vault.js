// The vault. Two strategies are locked behind glass; each month has two empty sockets on the door, one per strategy.
// It rattles when you try to open it. A flip clock counts the real days until the next thing happens.
import { T, backOut, clamp, colours, ease, mix, model, shadows, sign, smooth, spring } from './kit.js'
import { marbleColours, marbleShape, packed, paints, patch, turned, write } from './vault-kit.js'

const axis = 3.25, face = 0.9, stepAngle = Math.PI * 2 / 26.2                   // must match art/vault.py
const rings = [{ r: 2.185, hole: 0.178 }, { r: 1.6, hole: 0.142 }]              // outer: the first strategy, inner: the second
const angle = i => stepAngle * (i + 1.05 + (i > 11 ? 1.1 : 0))                   // clockwise from the top
const spot = (i, k) => [Math.sin(angle(i)) * rings[k].r, Math.cos(angle(i)) * rings[k].r]
const wide = { look: [0.18, 3.0, 0.4], tall: 6.7, wide: 11.3, yaw: 0.2, pitch: 0.075 }
const narrow = { look: [0.2, 2.62, 0.4], tall: 7.75, wide: 7.0, yaw: 0.13, pitch: 0.2 }

export async function vault(on) {
  const [body, props] = await Promise.all([packed('vault'), model('tokens')]), kit = paints(), { baked, gloss, brass: brassPaint } = kit
  const group = new T.Group(), root = new T.Group(), door = new T.Group(), hot = []; group.add(root)
  body.traverse(o => { if (o.isMesh) o.material = baked[o.material.name] ?? o.material })
  root.add(shadows(body)); body.traverse(o => { if (o.material === baked.Steel) o.receiveShadow = false }); const part = name => body.getObjectByName(name), wheel = part('Wheel'), lock = part('Lock')
  door.position.set(0, axis, 0); root.add(door)
  const leaf = part('Door'), rest = { wheel: wheel.position.clone(), lock: lock.position.clone() }
  const mesh = (geometry, material, parent, x = 0, y = 0, z = 0, cast = true) => { const m = new T.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m }

  // ---- sockets
  const matrix = new T.Matrix4(), at = new T.Vector3(), turn = new T.Quaternion(), size = new T.Vector3()
  const bowl = turned([[1.02, 0.0], [0.99, -0.12], [0.9, -0.42], [0.7, -0.72], [0.4, -0.9], [0, -0.96]], 20), tone = new Float32Array(bowl.attributes.position.count * 3)
  for (let i = 0; i < bowl.attributes.position.count; i++) { const deep = -bowl.attributes.position.getY(i); tone.fill(mix(0.75, 0.3, smooth(deep)), i * 3, i * 3 + 3) }
  bowl.setAttribute('color', new T.BufferAttribute(tone, 3)); bowl.rotateX(Math.PI / 2)
  const ringShape = turned([[1.2, 0], [1.18, 0.16], [1.1, 0.23], [1.02, 0.17], [0.98, 0.04], [0.98, -0.1]], 24).rotateX(Math.PI / 2)
  const cups = new T.InstancedMesh(bowl, gloss('#0b2745', { vertexColors: true, side: T.DoubleSide, roughness: 0.4, clearcoatRoughness: 0.2 }, 0.8), 48), rims = new T.InstancedMesh(ringShape, brassPaint({ roughness: 0.17 }), 48)
  for (let n = 0; n < 48; n++) { const k = n % 2, [x, y] = spot(n >> 1, k), h = rings[k].hole; matrix.compose(at.set(x, y, face), turn.identity(), size.set(h, h, h)); cups.setMatrixAt(n, matrix); rims.setMatrixAt(n, matrix) }
  cups.receiveShadow = rims.receiveShadow = true; door.add(cups, rims)
  const marble = new T.InstancedMesh(marbleShape(1), kit.keep(new T.MeshPhysicalMaterial({ roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.03 }), 0.75), 48); marble.castShadow = marble.receiveShadow = true; marble.frustumCulled = false; door.add(marble)
  // The month that comes next is lit.
  const glow = new T.MeshStandardMaterial({ color: '#ff8a3c', emissive: '#ff6a13', emissiveIntensity: 1, roughness: 0.4 }), lit = rings.map(({ hole }) => mesh(new T.TorusGeometry(hole * 1.1, hole * 0.17, 12, 40), glow, door, 0, 0, face + 0.02, false))
  const hoverRing = mesh(new T.TorusGeometry(1.12, 0.12, 12, 40), new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), door, 0, 0, face + 0.02, false); hoverRing.visible = false

  // ---- lettering on the door
  const text = map => { const m = new T.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0, transparent: true, roughness: 0.6, depthWrite: false }); written.push(m); return m }, written = []
  const px = 1536, reach = 2.44, letters = sign(px, px, (c, w, h, months) => {
    const u = w / 2 / reach; c.translate(w / 2, h / 2); c.textAlign = 'center'; c.textBaseline = 'middle'
    months.forEach((m, i) => { const a = angle(i), r = 1.88 * u; write(c, 'JFMAMJJASOND'[m % 100 - 1], Math.sin(a) * r, -Math.cos(a) * r + 0.012 * u, 0.172 * u, w, '#ffffff') })
    for (const [i, y] of [[0, 2.17], [12, -2.17]]) write(c, String(Math.floor(months[i] / 100)), 0, -y * u, 0.27 * u, w, '#ffd48a')
    c.setTransform(1, 0, 0, 1, 0, 0)
  })
  mesh(new T.PlaneGeometry(reach * 2, reach * 2), text(letters.texture), door, 0, 0, face + 0.006, false).renderOrder = 1

  // ---- behind the glass: the two strategies
  const shelf = [{ y: 0.0625, s: 0.74, gap: 0.435 }, { y: -0.4825, s: 0.58, gap: 0.335 }], shown = []
  const load = lists => {
    for (const x of shown) door.remove(x); shown.length = 0; const places = {}
    lists.forEach((list, k) => list.forEach((id, i) => { const { y, s, gap } = shelf[k]; (places[id] ??= []).push(new T.Matrix4().compose(new T.Vector3((i - (list.length - 1) / 2) * gap - 0.02, y + 0.28 * s, 0.7), new T.Quaternion().setFromEuler(new T.Euler(Math.PI / 2 - 0.1, 0, 0)), new T.Vector3(s, s, s))) }))
    for (const id in places) props.getObjectByName(`Token_${id}`).traverse(o => { if (!o.isMesh) return; const all = new T.InstancedMesh(o.geometry, o.material, places[id].length); places[id].forEach((m, i) => all.setMatrixAt(i, m)); door.add(all); shown.push(all) })
  }
  const cap = 0.44, a = 0.865, big = (a * a + cap * cap) / (2 * cap), domeShape = new T.SphereGeometry(big, 48, 20, 0, Math.PI * 2, 0, Math.asin(a / big)).translate(0, cap - big, 0).rotateX(Math.PI / 2)
  const film = mesh(domeShape, new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec3 n,v;void main(){float f=1.-abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(.88,.96,1.,.0+.6*pow(f,2.8));}' }), door, 0, 0, face + 0.15, false)
  const shine = mesh(domeShape, kit.keep(new T.MeshStandardMaterial({ color: '#ffffff', metalness: 1, roughness: 0.03, transparent: true, opacity: 0.1, blending: T.AdditiveBlending, depthWrite: false }), 1), door, 0, 0, face + 0.15, false)
  film.receiveShadow = shine.receiveShadow = false; film.renderOrder = 3; shine.renderOrder = 4

  // ---- the padlock's plate
  const plate = sign(512, 430, (c, w, h, day, rest) => { c.textAlign = 'center'; c.textBaseline = 'middle'; write(c, 'Locked', w / 2, h * 0.2, 84, w - 40, '#ffd48a'); write(c, day, w / 2, h * 0.52, 158, w - 30, '#ffffff'); write(c, rest, w / 2, h * 0.83, 84, w - 40, '#ffffff') })
  mesh(new T.PlaneGeometry(0.9, 0.756), text(plate.texture), lock, 0, -1.055, 0.272, false)

  // ---- the flip clock
  const clock = new T.Group(), cream = gloss('#fbf6ec'), brass = brassPaint(), ink = gloss('#0d2a4a', { roughness: 0.42, clearcoat: 0.5 }); group.add(clock)
  const cw = 1.02, ch = 1.46, r = 0.13, gap = 0.1, atlas = sign(1408, 200, (c, w, h) => { c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); for (let i = 0; i < 10; i++) write(c, String(i), (i + 0.5) * 128, h * 0.545, 186, 128, colours.ink) }); atlas.paint()
  const half = (up, back) => { // one half of a card, with round outer corners
    const s = new T.Shape(), x = cw / 2, y = ch / 2, g = 0.012; s.moveTo(-x, g); s.lineTo(x, g); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, g)
    const shape = new T.ShapeGeometry(s, 8), p = shape.attributes.position, n = shape.attributes.normal; if (!up) for (let i = 0; i < p.count; i++) p.setY(i, -p.getY(i))
    const base = Array.from({ length: p.count }, (_, i) => [p.getX(i) / cw + 0.5, p.getY(i) / ch + 0.5])
    if (up === !!back) { const index = shape.index; for (let i = 0; i < index.count; i += 3) { const q = index.getX(i); index.setX(i, index.getX(i + 1)); index.setX(i + 1, q) } }
    if (back) { for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 0, -1); for (let i = 0; i < p.count; i++) p.setZ(i, -0.004) }
    return { shape, digit(d) { const uv = shape.attributes.uv; base.forEach(([u, v], i) => uv.setXY(i, d === null ? 0.002 : (d + mix(0.04, 0.96, u)) / 11, d === null ? 0.01 : mix(0.02, 0.98, v))); uv.needsUpdate = true } }
  }
  const cards = gloss('#ffffff', { map: atlas.texture, emissiveMap: atlas.texture, emissive: '#ffd9a0', emissiveIntensity: 0, roughness: 0.42, clearcoat: 0.6 }, 0.5), wells = []
  const label = sign(1024, 172, (c, w, h, text) => { c.textAlign = 'center'; c.textBaseline = 'middle'; write(c, text, w / 2, h * 0.52, 118, w - 20, '#ffd48a') }), words = new T.MeshBasicMaterial({ map: label.texture, transparent: true, toneMapped: false, depthWrite: false })
  function build(count) {
    clock.clear(); wells.length = 0; const inner = count * cw + (count - 1) * gap, w = inner + 0.52, h = 2.42, lift = 0.24
    const name = mesh(new T.PlaneGeometry(w - 0.36, (w - 0.36) * 0.168), words, clock, 0, lift + 0.36, 0.52, false); name.renderOrder = 1
    const box = mesh(new T.RoundedBoxGeometry(w, h, 0.95, 6, 0.24), cream, clock, 0, lift + h / 2, 0); box.receiveShadow = true
    mesh(new T.RoundedBoxGeometry(w - 0.24, h - 0.3, 0.1, 4, 0.05), brass, clock, 0, lift + h / 2, 0.45); mesh(new T.RoundedBoxGeometry(w - 0.31, h - 0.37, 0.1, 4, 0.04), ink, clock, 0, lift + h / 2, 0.462)
    for (const s of [-1, 1]) {
      const foot = mesh(new T.CapsuleGeometry(0.13, 0.72, 6, 16).rotateX(Math.PI / 2), gloss('#ff5c08'), clock, s * (w / 2 - 0.36), 0.13, 0); foot.scale.set(1.25, 1, 1)
      mesh(turned([[0, 0], [0.2, 0], [0.24, 0.03], [0.24, 0.13], [0.21, 0.17], [0, 0.17]], 28).rotateZ(-s * Math.PI / 2), brass, clock, s * (w / 2 - 0.01), lift + h / 2, 0)
    }
    clock.add(patch(w + 1.1, 2.3, 0.6))
    for (let i = 0; i < count; i++) {
      const well = new T.Group(); well.position.set((i - (count - 1) / 2) * (cw + gap), lift + h / 2 + 0.19, 0.53); clock.add(well)
      const parts = { top: half(true), bottom: half(false), front: half(true), back: half(true, true) }, m = {}
      for (const k in parts) { parts[k].digit(null); m[k] = mesh(parts[k].shape, cards, well, 0, 0, 0, false) }
      const leaf2 = new T.Group(); leaf2.add(m.front, m.back); leaf2.position.z = 0.012; well.add(leaf2)
      for (const s of [-1, 1]) mesh(new T.CylinderGeometry(0.035, 0.035, 0.1, 14).rotateZ(Math.PI / 2), brass, well, s * (cw / 2 - 0.02), 0, 0.02)
      wells.push({ parts, leaf: leaf2, now: null, queue: [], t: 1, speed: 1 })
    }
  }
  const settle = w => { w.parts.top.digit(w.now); w.parts.bottom.digit(w.now); w.parts.front.digit(w.now); w.parts.back.digit(w.now); w.leaf.rotation.x = 0; w.t = 1 }
  let number = null
  function count(days, still) {
    const text = String(days).padStart(2, '0'); if (number === text) return
    const fresh = wells.length !== text.length; if (fresh) build(text.length)
    number = text; [...text].forEach((d, i) => { const w = wells[i]; d = Number(d); if (still) { w.queue = []; w.now = d; settle(w); return } w.queue = fresh ? Array.from({ length: 7 + i * 4 }, (_, n) => (d + 7 + i * 4 - 1 - n) % 10) : [d] })
  }

  // ---- floor
  const shade = patch(7.6, 5.2, 0.7); shade.position.z = 0.1; root.add(shade)

  // ---- things to press
  const nothing = new T.MeshBasicMaterial({ visible: false }), touch = (geometry, action, parent, x, y, z) => { const m = new T.Mesh(geometry, nothing); m.position.set(x, y, z); m.userData.action = action; parent.add(m); hot.push(m); return m }
  const pads = new T.InstancedMesh(new T.CircleGeometry(0.27, 12), nothing, 48); for (let n = 0; n < 48; n++) { const [x, y] = spot(n >> 1, n % 2); pads.setMatrixAt(n, matrix.makeTranslation(x, y, face + 0.05)) } pads.userData.action = { socket: true }; pads.computeBoundingSphere(); door.add(pads); hot.push(pads)
  // With a finger the wheel is only tapped, so that the page can still scroll.
  touch(new T.CylinderGeometry(1.42, 1.42, 0.3, 24).rotateX(Math.PI / 2), { wheel: true, drag: !matchMedia('(pointer: coarse)').matches }, door, 0, 0, 1.38)
  touch(new T.CylinderGeometry(2.85, 2.85, 1.6, 32).rotateX(Math.PI / 2), { tug: true }, door, 0, 0, 0)
  touch(new T.BoxGeometry(1.3, 1.7, 0.6), { tug: true }, lock, 0, -0.85, 0)

  // ---- state
  let small = false, slots = [], calm = true, seen = false, spin = [0, 0], swing = [0, 0], rock = [0, 0], pull = [0, 0], held = null, hover = null, hoverSize = 0, clockHop = [0, 0], since = 0, idle = 6
  const view = { ...wide, look: [...wide.look], swing: 0.8 }, anchor = new T.Vector3()
  const rattle = (power = 1) => { spin[1] += 5.5 * power; pull[1] += 1.5 * power; rock[1] += 0.55 * power; swing[1] += 5 * power; idle = 0 }

  /** The free height above the floor on the left, under the words of the page. */
  const room = () => { const b = api.stage.getBoundingClientRect(), unit = Math.min(b.height / wide.tall, b.width / wide.wide); return (b.top + b.height / 2 - (api.above?.getBoundingClientRect().bottom ?? 0)) / unit + wide.look[1] - 0.32 }
  const api = {
    group, hot, view,
    night(dark) {
      api.sun.shadow.normalBias = 0.045; kit.night(dark); if (dark) { api.sun.intensity = 1.9; api.sun.color.set('#ffdcb0'); api.scene.environmentIntensity = 1.2 } else api.sun.color.set('#fff3df')
      for (const m of written) m.emissiveIntensity = dark ? 0.55 : 0
      cards.emissiveIntensity = dark ? 0.3 : 0; baked.Glow.emissiveIntensity = dark ? 0.95 : 0.32
    },
    set(next) { // { slots, strategies: letters per ring, days, locked: ['23 Dec', '2026'] }
      slots = next.slots; load(next.strategies); letters.paint(slots.map(s => s.month)); plate.paint(...next.locked)
      const now = slots.findIndex(s => s.next); lit.forEach((m, k) => { m.visible = now >= 0; if (now >= 0) { const [x, y] = spot(now, k); m.position.set(x, y, face + 0.02) } })
      for (let n = 0; n < 48; n++) marble.setColorAt(n, slots[n >> 1].scores ? marbleColours[slots[n >> 1].scores[n % 2]] : marbleColours.behind); marble.instanceColor.needsUpdate = true; marble.count = slots.filter(s => s.scores).length * 2; marble.visible = marble.count > 0
    },
    days(n, text) { api.number = n; label.paint(text); if (seen) count(n, calm) },
    begin(still) { seen = true; calm = still; count(api.number, still) },
    /** Somebody tries to open it. */
    tug() { rattle() },
    over(hit) { const n = hit?.action.socket ? hit.instance : null; if (n !== hover) { hover = n; on.socket(n === null ? null : n >> 1) } },
    press(hit) { if (hit.action.socket) { hover = hit.instance; on.socket(hit.instance >> 1, true) } else if (!hit.action.drag) on.tug() },
    drag(phase, hit, { dx, dy, tap }) {
      if (phase === 'start') { held = 0; return }
      // It gives a little, like a real locked wheel, and no more.
      if (phase === 'move') { const far = dx - dy * 0.4; held = Math.sign(far) * 0.42 * (1 - Math.exp(-Math.abs(far) / 90)); return }
      const strong = Math.abs(held) > 0.12; held = null; if (tap || strong) on.tug()
    },
    /** Where to hang a note: above a socket, or above the whole vault. In the units of this scene. */
    anchor: i => i === null ? anchor.set(0, small ? 1.3 : 0.3, 1.8).applyMatrix4(root.matrixWorld) : anchor.set(spot(i, 0)[0], axis + spot(i, 0)[1] + 0.2, 1).applyMatrix4(root.matrixWorld),
    busy: () => !seen || since < 3 || wells.some(w => w.queue.length || w.t < 1),
    update(dt, time, { still }) {
      const box = api.stage.getBoundingClientRect(), tight = small = box.width < box.height * 1.25, base = tight ? narrow : wide
      for (const k of ['tall', 'wide', 'yaw', 'pitch']) view[k] = base[k]; for (let i = 0; i < 3; i++) view.look[i] = base.look[i]
      root.position.x = tight ? 0 : 1.95; root.position.y = 0; root.rotation.y = tight ? -0.14 : -0.26
      clock.position.set(tight ? -1.75 : -3.55, 0, tight ? 3.5 : 1.35); clock.rotation.y = tight ? 0.12 : 0.24; clock.scale.setScalar(tight ? 0.62 : clamp(room() / 2.95, 0.5, wells.length > 2 ? 0.88 : 1.04))
      if (seen) since += still ? 9 : dt
      if (still) { spin = [0, 0]; swing = [0, 0]; rock = [0, 0]; pull = [0, 0] } else {
        spin = held !== null ? [ease(spin[0], held, 24, dt), 0] : spring(...spin, 0, dt, 260, 11); swing = spring(...swing, 0, dt, 26, 1.5); rock = spring(...rock, 0, dt, 520, 10); pull = spring(...pull, 0, dt, 620, 17)
        // Now and then it stirs by itself, to show that it can be touched.
        idle += dt; if (seen && idle > 9 && held === null) { rattle(0.28); idle = 1 }
      }
      wheel.rotation.z = -spin[0]; const out = Math.max(-0.012, pull[0]); for (const o of [door, leaf]) o.position.z = out; wheel.position.z = rest.wheel.z + out + Math.abs(pull[0]) * 0.4; lock.position.z = rest.lock.z + out
      lock.rotation.z = swing[0] * 0.5 + spin[0] * 0.12; lock.rotation.x = -Math.abs(swing[0]) * 0.12
      root.rotation.z = rock[0]; root.position.y = Math.abs(rock[0]) * 1.5
      glow.emissiveIntensity = still ? 1 : 1.15 + 0.65 * Math.sin(time * 3.2); const beat = still ? 1 : 1 + 0.06 * Math.sin(time * 3.2); for (const m of lit) m.scale.setScalar(beat)
      hoverSize = ease(hoverSize, hover === null ? 0 : 1, 18, still ? 1 : dt); hoverRing.visible = hoverSize > 0.03; if (hover !== null) { const [x, y] = spot(hover >> 1, hover % 2); hoverRing.position.set(x, y, face + 0.02) } if (hoverRing.visible) hoverRing.scale.setScalar(rings[(hover ?? 0) % 2].hole * hoverSize)

      // marbles drop into their sockets, month by month
      if (marble.visible) for (let n = 0; n < marble.count; n++) {
        const s = slots[n >> 1], k = n % 2, t = still ? 1 : clamp((since - 0.5 - (n >> 1) * 0.07 - k * 0.1) / 0.55), [x, y] = spot(n >> 1, k), h = rings[k].hole
        if (!s?.scores || t <= 0) { marble.setMatrixAt(n, matrix.makeScale(0, 0, 0)); continue }
        const fly = 1 - smooth(t * 1.25), hop = t > 0.8 ? Math.sin((t - 0.8) / 0.2 * Math.PI) * 0.05 : 0
        marble.setMatrixAt(n, matrix.compose(at.set(x + fly * 0.35, y + fly * 0.9, face - 0.03 + fly * 1.5 + hop), turn.identity(), size.setScalar(h * 0.93 * clamp(t * 6))))
      }
      marble.instanceMatrix.needsUpdate = true

      // flaps
      for (const w of wells) {
        if (w.t >= 1 && w.queue.length) {
          const to = w.queue.shift(); w.next = to; w.parts.top.digit(to); w.parts.back.digit(to); backwards(w.parts.back, to); w.parts.front.digit(w.now); w.parts.bottom.digit(w.now); w.t = 0; w.speed = 1 / mix(0.34, 0.085, clamp(w.queue.length / 5))
        }
        if (w.t < 1) { w.t = Math.min(1, w.t + dt * w.speed); w.leaf.rotation.x = Math.PI * w.t * w.t; if (w.t >= 1) { w.now = w.next; settle(w); if (!w.queue.length) clockHop[1] += 0.9 } }
      }
      clockHop = still ? [0, 0] : spring(...clockHop, 0, dt, 420, 14); clock.position.y = Math.max(0, clockHop[0])
      on.moved?.()
    }
  }
  /** The back of a falling flap shows the lower half of the new number, upside down until it lands. */
  function backwards(card, d) { const uv = card.shape.attributes.uv, p = card.shape.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (d + mix(0.04, 0.96, p.getX(i) / cw + 0.5)) / 11, mix(0.02, 0.98, 0.5 - p.getY(i) / ch)); uv.needsUpdate = true }
  return api
}
