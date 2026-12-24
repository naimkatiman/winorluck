// The luck machine pulled apart along drawn lines, like a technical model. Every part is the real one from the first screen:
// machine.glb is cut into its parts here, and inside.glb adds the works and the lids that were hidden while it was closed.
import { T, clamp, colours, ease, mix, model, random, sign, smooth, spring } from './kit.js'
import { globeOf } from './globe.js'
import { bins, marbles, plan } from './luck.js'

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const normal = V(0, Math.cos(Math.atan2(0.595, 0.78)), Math.sin(Math.atan2(0.595, 0.78))) // of the console

/** Which part of the exhibit a piece of the machine belongs to. `a` and `b` are the corners of the piece. */
function partOf(a, b) {
  const middle = (a.x + b.x) / 2
  if (b.z < -0.66 && a.y > 1.5) return 'door'
  if (b.y > 5.6 || (a.y > 5.45 && Math.abs(middle) < 0.1 && b.x < 0.45)) return 'hopper'
  if (a.y > 4.59 && b.y < 4.625) return null // the inside of the funnel's throat
  if (a.y > 4.58) return a.z > 0.49 && b.y < 5.3 && b.x - a.x > 2 && b.x < 1.4 ? 'sign' : 'crown'
  if (a.x > 1.95 && a.y > 2.1 && b.x < 2.25) return 'side'
  if (a.z > 0.32 && a.y > 1.35 && b.y < 4.7 && b.x - a.x > 3) return 'frame'
  if (a.z >= 0.29 && a.y > 0.5 && b.y < 1.4) return 'console'
  if (b.y < 0.62 && !(b.z < 0.46 && a.y > 0.44)) return 'plinth'
  return 'case'
}

/** Cuts a mesh into loose pieces and hands each to `keep(piece)`, in the coordinates of the machine. */
function cut(mesh, root, keep) {
  const { position, normal: directions, color } = mesh.geometry.attributes, index = mesh.geometry.index.array, up = new Int32Array(position.count).map((_, i) => i)
  const top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }
  for (let i = 0; i < index.length; i += 3) { up[top(index[i])] = top(index[i + 1]); up[top(index[i + 1])] = top(index[i + 2]) }
  const place = new T.Matrix4().copy(root.matrixWorld).invert().multiply(mesh.matrixWorld), turn = new T.Matrix3().getNormalMatrix(place), pieces = new Map(), v = V()
  for (let i = 0; i < index.length; i++) { const id = top(index[i]); let p = pieces.get(id); if (!p) pieces.set(id, p = { ids: new Map(), index: [], points: [], turns: [], shade: [], a: V(99, 99, 99), b: V(-99, -99, -99) })
    let at = p.ids.get(index[i])
    if (at === undefined) {
      p.ids.set(index[i], at = p.ids.size); v.fromBufferAttribute(position, index[i]).applyMatrix4(place); p.points.push(v.x, v.y, v.z); p.a.min(v); p.b.max(v)
      v.fromBufferAttribute(directions, index[i]).applyMatrix3(turn).normalize(); p.turns.push(v.x, v.y, v.z)
      // The shade between the parts was made for the closed machine: most of it goes when they part.
      if (color) p.shade.push(...[color.getX(index[i]), color.getY(index[i]), color.getZ(index[i])].map(x => x ** 0.6)); else p.shade.push(1, 1, 1)
    }
    p.index.push(at) }
  for (const p of pieces.values()) keep(p)
}
/** All paints in one material: colour, metal and gloss come with every point, so that each part is a single draw. */
function skinned(night) {
  const m = new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06 })
  m.onBeforeCompile = s => {
    s.uniforms.night = night
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 skin;varying vec4 vSkin;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin=skin;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float night;varying vec4 vSkin;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vSkin.y;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vSkin.x;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat=vSkin.z;material.clearcoatRoughness=max(vSkin.w,.0525);')
      // Metal mirrors the lamps of the studio, not its blue walls: brass stays golden, with light and dark bands.
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n{float l=dot(radiance,vec3(.34,.48,.18));l=mix(l,l*l*1.3,.75-.7*night);radiance=mix(radiance,vec3(1.06,1.,.92)*l*(1.25+1.1*night),vSkin.x*.9);}')
  }
  return m
}
const gold = { r: 0.95, g: 0.6, b: 0.17 } // brass as it is; the shared paint is redder, to make up for the blue walls
const paintOf = m => ({ ...(m.name === 'Brass' ? gold : { r: m.color.r, g: m.color.g, b: m.color.b }), skin: [m.metalness > 0.3 ? 1 : 0, m.roughness, m.clearcoat ?? 0, m.clearcoatRoughness ?? 0] })
const solid = (p, from, material) => {
  const g = new T.BufferGeometry(), points = new Float32Array(p.points)
  for (let i = 0; i < points.length; i += 3) { points[i] -= from.x; points[i + 1] -= from.y; points[i + 2] -= from.z }
  g.setAttribute('position', new T.BufferAttribute(points, 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(p.turns), 3)); g.setIndex(p.index)
  const { r, g: green, b, skin } = paintOf(material), n = points.length / 3, coat = new Uint8Array(n * 4), colour = new Float32Array(p.shade)
  for (let i = 0; i < n; i++) { colour[i * 3] *= r; colour[i * 3 + 1] *= green; colour[i * 3 + 2] *= b; for (let k = 0; k < 4; k++) coat[i * 4 + k] = skin[k] * 255 }
  g.setAttribute('color', new T.BufferAttribute(colour, 3)); g.setAttribute('skin', new T.BufferAttribute(coat, 4, true))
  return g
}

// Where every part goes. home: its middle in the closed machine; far: how it moves; when: its turn, from 0 to 1.
const sets = {
  wide: {
    door: [0, 0.3, -4.7], works: [0, 0.3, -0.6], case: [0, 0.3, -3.4], side: [0.75, 0.3, -3.4], board: [0, 0.3, 2], flag: [0, 0.3, 2.7], frame: [0, 0.3, 3.7], console: [0, 0.3, 5.4],
    crown: [0, 1, -3.4], sign: [0, 1, -2.1], hopper: [0, 1.15, -3.4], plinth: [0, 0, -3.4], tray: [0, 0, -1.2], lift: 0.75, view: { look: [0, 3.42, 0.15], tall: 9.95, wide: 11.7, yaw: 0.76, pitch: 0.28 }
  },
  tall: {
    door: [0, 0.75, -3.7], works: [0, 0.75, -0.5], case: [0, 0.75, -2.7], side: [0.55, 0.75, -2.7], board: [0, 0.75, 1.5], flag: [0, 0.75, 2], frame: [0, 0.75, 2.7], console: [0, 0, 4],
    crown: [0, 1.7, -2.7], sign: [0, 1.7, -1.6], hopper: [0, 1.95, -2.7], plinth: [0, 0, -2.7], tray: [0, 0, -0.9], lift: 0.7, view: { look: [0, 3.75, 0], tall: 11.6, wide: 9.9, yaw: 0.7, pitch: 0.36 }
  }
}
const turns = { console: [0, 0.6], tokens: [0.45, 0.85], frame: [0.08, 0.68], flag: [0.16, 0.74], board: [0.22, 0.78], hopper: [0.1, 0.62], crown: [0.16, 0.7], sign: [0.3, 0.8], side: [0.35, 0.85], case: [0.25, 0.8], plinth: [0.25, 0.8], tray: [0.4, 0.9], works: [0.36, 0.92], door: [0.42, 1] }
const closed = { look: [0, 3.05, 0.1], tall: 7.6, wide: 6.6, yaw: 0.5, pitch: 0.16 }
// Where a button's line starts, from the middle of its part, and where the button stands: [right, down, side] in pixels.
const spots = {
  tokens: ['tokens', [0, 0.05, 0.27], [-46, -80], [0, -40, -1]], dial: ['knob', [0, 0.16, 0], [136, 6], [0, 56, 1]], switch: ['switch', [0.02, 0.2, 0.08], [-40, 128], [0, 84, -1]], board: ['board', [-1.1, 1.35, 0.25], [-84, -80], [0, -34, -1]],
  flag: ['flag', [0, 1.6, 0], [-232, 0], [0, 6, -1]], sign: ['sign', [-1.1, 0.1, 0.05], [-110, -40], [0, -64, -1]], history: ['works', [-0.72, 1.0, 0.3], [-66, -112], [0, -84, -1]], tray: ['tray', [1.1, 0.1, 0.35], [104, 36], [0, 12, 1]]
}

export async function inside({ results, state, stage, on }) {
  const [machine, props, extra] = await Promise.all([model('machine'), model('tokens'), model('inside')])
  const group = new T.Group(), get = (root, name) => root.getObjectByName(name), parts = {}
  const homes = { door: [0, 2.95, -0.7], works: [0, 3, -0.6], case: [0, 2.6, 0], side: [2.05, 2.7, 0.12], board: [0, 3.04, 0], flag: [0, 1.5, 0.262], frame: [0, 3.05, 0.45], console: [0, 0.95, 0.8], crown: [0, 5, 0], sign: [0, 4.98, 0.6], hopper: [0, 5.7, 0.14], plinth: [0, 0.3, 0], tray: [0, 0.12, 0.88] }
  for (const [name, at] of Object.entries(homes)) { const g = new T.Group(); g.position.set(...at); group.add(g); parts[name] = { name, g, home: V(...at), far: V(), push: [0, 0], meshes: [] } }

  // ---- cut the machine; one mesh for each part and paint
  machine.updateWorldMatrix(true, true)
  const body = get(machine, 'LuckMachine').children.find(o => o.name.startsWith('Machine')), piles = {}, night = { value: 0 }, skin = skinned(night), pile = (part, geometry) => (piles[part] ??= []).push(geometry)
  const bodies = []; body.traverse(o => o.isMesh && bodies.push(o))
  for (const mesh of bodies) cut(mesh, machine, p => { const name = partOf(p.a, p.b); if (name) pile(name, solid(p, parts[name].home, mesh.material)) })
  const whole = (object, root, part) => object.traverse(o => { if (o.isMesh) cut(o, root, p => pile(part, solid(p, parts[part].home, o.material))) })
  extra.updateWorldMatrix(true, true)
  for (const [node, part] of [['Plate', 'works'], ['CaseTop', 'case'], ['CaseFront', 'case'], ['PlinthTop', 'plinth'], ['DoorIn', 'door'], ['Board', 'board'], ['CrownFill', 'crown'], ['Pipe', 'hopper'], ['SidePatch', 'case'], ['FrameTop', 'frame']]) whole(get(extra, node), extra, part)
  whole(get(machine, 'Tray'), machine, 'tray')
  const bowl = globeOf(0.06), spot0 = new T.Matrix4(); bowl.nest.forEach(([x, y, z], i) => bowl.stock.setMatrixAt(i, spot0.makeTranslation(x, y, z))); bowl.group.position.set(0, 0.5, 0); bowl.stock.castShadow = false; parts.hopper.g.add(bowl.group)
  const put = (geometries, to) => { const m = new T.Mesh(geometries.length > 1 ? T.mergeGeometries(geometries) : geometries[0], skin); m.castShadow = m.receiveShadow = true; to.add(m); return m }
  for (const [part, geometries] of Object.entries(piles)) put(geometries, parts[part].g)

  // ---- pieces that move by themselves
  /** A copy of a node as one mesh that turns about its own pivot, in a seat on its part. */
  const copy = (root, name, part) => {
    const o = get(root, name), seat = new T.Group(), c = new T.Group(), all = []; o.updateWorldMatrix(true, true)
    o.parent.getWorldQuaternion(seat.quaternion); o.getWorldPosition(seat.position).sub(parts[part].home)
    o.traverse(x => { if (x.isMesh && x.material.visible) cut(x, o, p => all.push(solid(p, V(), x.material))) })
    put(all, c); seat.add(c); parts[part].g.add(seat); return { seat, c }
  }
  const machineAt = V().setFromMatrixPosition(machine.matrixWorld)
  const { c: lever } = copy(machine, 'Lever', 'side')
  const knob = copy(machine, 'Knob', 'console'), exit = copy(machine, 'ExitSwitch', 'console')
  const lids = [knob, exit].map(x => ({ ...x, from: x.seat.position.clone() }))
  const wheels = { History: [-1, 0.05], Years: [-1, 0.05], Second: [1, 0.05 * 60 / 25], Third: [1, 0.05 * 60 / 20], Balance: [0, 0] }, wheel = {}
  for (const name of Object.keys(wheels)) wheel[name] = copy(extra, name, 'works').c

  // The years on the big wheel: one turn is the whole of the data.
  const from = Math.floor(results.from / 100) + (results.from % 100 - 1) / 12, through = Math.floor(results.through / 100) + results.through % 100 / 12
  const years = sign(1024, 1024, (c, w) => {
    c.fillStyle = '#fdf6e8'; c.fillRect(0, 0, w, w); c.translate(w / 2, w / 2); const unit = w / 2.1
    for (let y = Math.ceil(from); y < through; y++) {
      const a = (y - from) / (through - from) * Math.PI * 2, ten = y % 10 === 0; c.save(); c.rotate(a)
      c.fillStyle = ten ? '#d14a00' : colours.ink; c.fillRect(ten ? -4 : -2, -1.028 * unit, ten ? 8 : 4, (ten ? 0.075 : 0.045) * unit)
      if (ten) { c.fillStyle = colours.ink; c.font = '600 66px Outfit, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(y, 0, -0.868 * unit) }
      c.restore()
    }
    c.setTransform(1, 0, 0, 1, 0, 0)
  })
  years.paint(); years.texture.flipY = false
  const dial = get(extra, 'Years').children[0].clone(); dial.material = dial.material.clone(); dial.material.map = years.texture; dial.material.color.set('#fff'); dial.receiveShadow = true; wheel.Years.clear(); wheel.Years.add(dial)

  // ---- lamps and the sign
  const bulbs = []; for (let i = 1; i <= 9; i++) get(machine, `Lamp_${i}`)?.traverse(o => { if (o.isMesh) { const g = new T.BufferGeometry(), m = o.matrixWorld; g.setAttribute('position', o.geometry.attributes.position.clone()); g.setAttribute('normal', o.geometry.attributes.normal.clone()); g.setIndex(o.geometry.index.clone()); g.applyMatrix4(m).translate(0, -5, 0); bulbs.push(g) } })
  const lamp = new T.MeshStandardMaterial({ color: '#fff1d6', emissive: '#ffb45e', emissiveIntensity: 0.7, roughness: 0.3, side: T.DoubleSide })
  if (bulbs.length) parts.crown.g.add(new T.Mesh(T.mergeGeometries(bulbs), lamp))
  const words = sign(1300, 275, (c, w, h, text) => { c.fillStyle = colours.ink; c.fillRect(0, 0, w, h); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.font = '600 136px Outfit, sans-serif'; c.fillText(text, w / 2, h * 0.53) })
  words.texture.flipY = false; let said = ''
  const say = text => { if (text !== said) words.paint(said = text) }
  const screen = get(machine, 'Screen').clone(); screen.material = new T.MeshBasicMaterial({ map: words.texture, toneMapped: false }); screen.castShadow = false; screen.position.set(0, 4.98, 0.62).sub(parts.sign.home); parts.sign.g.add(screen)
  const back = new T.Mesh(new T.RoundedBoxGeometry(2.6, 0.55, 0.08, 3, 0.03), new T.MeshPhysicalMaterial({ color: '#142b49', roughness: 0.36, clearcoat: 0.6, clearcoatRoughness: 0.1 })); back.position.set(0, 0, -0.115); back.castShadow = true; parts.sign.g.add(back)

  // ---- the board: pins, walls, marbles, the tinted zone; the flag; the glass
  const left = -1.6, floor = 1.5, top = 4.6, cell = 3.2 / bins, size = 0.06, half = cell / 2, rows = 7, wallTop = 3.02
  const board = new T.Group(); board.position.copy(parts.board.home).negate().setZ(0.012); parts.board.g.add(board)
  const matrix = new T.Matrix4(), spot = V(), turn = new T.Quaternion(), one = V(1, 1, 1), none = V()
  const pins = []; for (let r = 0; r < rows; r++) for (let i = 0; i <= bins; i++) { const x = left + i * cell + (r % 2 ? 0 : half); if (x > left + 0.03 && x < -left - 0.03) pins.push([x, 4.36 - r * 0.185]) }
  const brass = g => { const n = g.attributes.position.count, colour = new Float32Array(n * 3), coat = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { colour.set([gold.r, gold.g, gold.b], i * 3); coat.set([255, 71, 0, 0], i * 4) } g.setAttribute('color', new T.BufferAttribute(colour, 3)); g.setAttribute('skin', new T.BufferAttribute(coat, 4, true)); return g }
  const pin = new T.InstancedMesh(brass(new T.LatheGeometry([[0.011, 0], [0.011, 0.17], [0.026, 0.185], [0.03, 0.2], [0.024, 0.216], [0, 0.224]].map(p => new T.Vector2(...p)), 8).rotateX(Math.PI / 2)), skin, pins.length)
  pins.forEach(([x, y], i) => pin.setMatrixAt(i, matrix.makeTranslation(x, y, 0)))
  const wall = new T.InstancedMesh(new T.RoundedBoxGeometry(0.012, wallTop - floor, 0.2, 1, 0.005), new T.MeshPhysicalMaterial({ color: '#cfe9f8', roughness: 0.12, transparent: true, opacity: 0.5 }), bins - 1)
  for (let i = 1; i < bins; i++) wall.setMatrixAt(i - 1, matrix.makeTranslation(left + i * cell, (wallTop + floor) / 2, 0.12))
  const ball = new T.InstancedMesh(new T.SphereGeometry(size, 12, 8), new T.MeshPhysicalMaterial({ roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05 }), marbles)
  ball.instanceMatrix.setUsage(T.DynamicDrawUsage); ball.frustumCulled = false
  pin.castShadow = true; pin.receiveShadow = wall.receiveShadow = true
  const zone = new T.Mesh(new T.PlaneGeometry(1, 1).translate(0.5, 0.5, 0), new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;void main(){gl_FragColor=vec4(.93,.27,.05,mix(.62,.1,smoothstep(0.,.85,u.y)));}' }))
  zone.position.set(left, floor, 0.004); zone.scale.y = top - floor; board.add(pin, wall, ball, zone)
  const flag = new T.Group(), cloth = [], pole = get(props, 'Flag'); pole.updateWorldMatrix(true, true); pole.traverse(o => { if (o.isMesh) cut(o, pole, p => cloth.push(solid(p, V(), o.material))) }); put(cloth, flag); flag.scale.set(0.8, 1.86, 0.8); parts.flag.g.add(flag)
  const glass = new T.Mesh(new T.PlaneGeometry(3.2, 3.1), new T.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.1, roughness: 0.03, envMapIntensity: 1.6, depthWrite: false }))
  const shine = sign(256, 256, c => { const g = c.createLinearGradient(0, 0, 256, 256); for (const [s, a] of [[0, 0.34], [0.2, 0.16], [0.201, 0], [0.3, 0], [0.301, 0.16], [0.36, 0.12], [0.361, 0], [1, 0]]) g.addColorStop(s, `rgba(255,255,255,${a})`); c.fillStyle = g; c.fillRect(0, 0, 256, 256) }); shine.paint()
  const streak = new T.Mesh(glass.geometry, new T.MeshBasicMaterial({ map: shine.texture, transparent: true, depthWrite: false, toneMapped: false }))
  glass.position.set(0, 0, -0.14); streak.position.set(0, 0, -0.135); glass.renderOrder = 3; streak.renderOrder = 4; parts.frame.g.add(glass, streak)

  // ---- tokens above their seats
  const letters = ['r', 'c', 'p', 'q'], tokens = letters.map((letter, i) => {
    const g = new T.Group(), all = [], coin = get(props, `Token_${letter}`); coin.updateWorldMatrix(true, true); coin.traverse(o => { if (o.isMesh) cut(o, coin, p => all.push(solid(p, V(), o.material))) }); put(all, g); parts.console.g.add(g)
    const slot = get(machine, `Slot_${letter}`); return { letter, g, home: V().setFromMatrixPosition(slot.matrixWorld).sub(machineAt).sub(parts.console.home), turn: slot.getWorldQuaternion(new T.Quaternion()), hop: [0, 0], i }
  })

  // ---- the drawing: lines between the parts, and their outlines on the floor
  const ink = (vertex, fragment, uniforms) => new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms, vertexShader: vertex, fragmentShader: fragment }), shown = { value: 0 }
  const wires = new T.InstancedMesh(new T.CylinderGeometry(0.013, 0.013, 1, 6, 1, true).translate(0, 0.5, 0), ink(
    'varying float far;void main(){far=position.y*length(instanceMatrix[1].xyz);gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
    'uniform float shown;varying float far;void main(){if(fract(far/.26)>.62)discard;gl_FragColor=vec4(1.,1.,1.,.9*shown);}', { shown }), 24)
  wires.frustumCulled = false; group.add(wires)
  const yUp = V(0, 1, 0), aim = V(), link = (i, a, b) => { aim.subVectors(b, a); const long = aim.length(); wires.setMatrixAt(i, long < 0.02 ? matrix.makeScale(0, 0, 0) : matrix.compose(a, turn.setFromUnitVectors(yUp, aim.divideScalar(long)), spot.set(1, long, 1))) }
  const sheet = sign(2048, 2048, (c, w) => {
    const u = w / 22; c.translate(w / 2, w / 2 - 0.3 * u); c.strokeStyle = '#fff'
    const rows_ = Object.fromEntries(['door', 'works', 'case', 'board', 'frame', 'console'].map(n => [n, layout[n][2]]))
    c.lineWidth = 2.4; c.globalAlpha = 0.95
    const box = (z, w2, d) => { c.beginPath(); c.roundRect(-w2 * u, (z - d) * u, 2 * w2 * u, 2 * d * u, 0.1 * u); c.stroke() }
    box(rows_.door - 0.7, 1.5, 0.07); box(rows_.works - 0.4, 1.74, 0.28); box(rows_.board, 1.65, 0.12); box(rows_.frame + 0.45, 1.75, 0.1); box(rows_.console + 0.78, 2.18, 0.48)
    c.globalAlpha = 0.8; c.setLineDash([0.34 * u, 0.09 * u, 0.06 * u, 0.09 * u]); c.beginPath(); c.moveTo(0, -8.6 * u); c.lineTo(0, 9.2 * u); c.stroke(); c.setLineDash([])
    for (const x of [-2.6]) { c.globalAlpha = 0.8; c.beginPath(); c.moveTo(x * u, (rows_.door - 0.7) * u); c.lineTo(x * u, (rows_.console + 1.26) * u); c.stroke(); for (const z of [rows_.door - 0.7, rows_.works - 0.4, 0 + rows_.case, rows_.board, rows_.frame + 0.45, rows_.console + 1.26]) { c.beginPath(); c.moveTo((x - 0.16) * u, z * u); c.lineTo((x + 0.16) * u, z * u); c.stroke() } }
    c.setTransform(1, 0, 0, 1, 0, 0)
  })
  const paper = new T.Mesh(new T.PlaneGeometry(22, 22).rotateX(-Math.PI / 2), ink(
    'varying vec2 u;varying vec3 at;void main(){u=uv;at=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    `uniform float shown;uniform sampler2D map;varying vec2 u;varying vec3 at;
    float grid(float s,float w){vec2 p=at.xz/s,d=fwidth(p),l=abs(fract(p-.5)-.5)/d;return (1.-min(min(l.x,l.y)/w,1.))*clamp(1.-max(d.x,d.y)*2.,0.,1.);}
    void main(){float r=length(at.xz*vec2(1.25,.9));float fade=1.-smoothstep(4.2,8.6,r);float g=max(grid(1.,1.1)*.34,grid(.25,1.)*.13)*fade;gl_FragColor=vec4(1.,1.,1.,max(g,texture2D(map,u).a*.85)*shown);}`, { shown, map: { value: sheet.texture } }))
  paper.position.y = 0.004; group.add(paper)

  // ---- press the parts themselves
  const hot = [], touch = (parent, name, w, h, d, x = 0, y = 0, z = 0) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ visible: false })); m.position.set(x, y, z); m.userData.action = { part: name }; parent.add(m); hot.push(m) }
  touch(parts.works.g, 'history', 3.4, 2.9, 0.4, 0, 0, 0.1); touch(parts.board.g, 'board', 3.3, 3.2, 0.3); touch(parts.flag.g, 'flag', 0.6, 2.4, 0.2, 0.15, 1.1); touch(parts.sign.g, 'sign', 2.7, 0.65, 0.2); touch(parts.tray.g, 'tray', 2.8, 0.5, 1)
  touch(knob.seat, 'dial', 0.5, 0.35, 0.5, 0, 0.1); touch(exit.seat, 'switch', 0.4, 0.7, 0.4, 0, 0.25); for (const t of tokens) touch(t.g, 'tokens', 0.6, 0.16, 0.6)

  // ---- state
  let layout, kind = '', picked = null, since = 0, calm = 0, goal = 0, open = 0, balls = [], pour = 9, flagX = [0, 0], still = false, seen = false, beat = 0, wheelTurn = 0, dialTurn = [0, 0], exitTurn = [0, 0], leverTurn = [0, 0], zoom = 0, sized = ''
  const focus = V(), plain = new T.Color('#f7fbff'), hit = new T.Color(colours.orange), tint = new T.Color(), view = { ...closed, look: [...closed.look], fov: 16 }
  const place = {}; let now = state
  function lay(s) {
    now = s; const r = results.strategies.find(x => x.id === s.mix + (s.exit ? '-x' : '')).costs[s.costs], p = plan(results.luck[s.costs], r.score, r.chance), next = random(11), filled = Array(bins).fill(0)
    balls = p.list.map((m, i) => { const n = filled[m.bin]++, off = half - 0.007 - size, x = left + (m.bin + 0.5) * cell + (n % 2 ? 1 : -1) * off, path = [[(next() - 0.5) * 0.25, top - 0.06]]
      for (let k = 0; k < rows; k++) { const share = (k + 1) / (rows + 1), aimed = mix(path[0][0], x, share) + (next() - 0.5) * cell * 2.2 * (1 - share), shift = k % 2 ? half : 0; path.push([clamp(left + Math.round((aimed - left - shift) / cell) * cell + shift, left + 0.05, -left - 0.05) + (next() - 0.5) * 0.03, 4.36 - k * 0.185 + 0.07]) }
      path.push([left + (m.bin + 0.5) * cell, wallTop + 0.02]); return { beat: m.beat, x, y: floor + size + n * Math.sqrt(4 * size * size - 4 * off * off), z: 0.13 + (next() - 0.5) * 0.035, start: (i + next() * 0.7) / marbles * 3.2, path } })
    zone.userData.goal = p.flag; pour = Math.max(pour, 9); drawn = false
  }
  let drawn = false
  function marble(b, t) {
    const step = 0.09, k = t / step, i = Math.floor(k); if (t < 0) return null
    if (i < b.path.length - 1) { const f = k - i, [x0, y0] = b.path[i], [x1, y1] = b.path[i + 1]; return spot.set(mix(x0, x1, f), mix(y0, y1, f * f) + (i ? 0.2 * f * (1 - f) : 0), b.z) }
    const s = t - step * (b.path.length - 1), [x0, y0] = b.path.at(-1), y = y0 - 7 * s * s; return y > b.y ? spot.set(mix(x0, b.x, clamp(s * 5)), y, b.z) : spot.set(b.x, b.y, b.z)
  }
  function shape() {
    const b = stage.getBoundingClientRect(), key = `${Math.round(b.width)}x${Math.round(b.height)}`; if (key === sized || !b.width) return
    sized = key; const next = innerWidth <= 900 ? 'tall' : 'wide'
    if (next !== kind) { kind = next; layout = sets[kind]; for (const n in parts) parts[n].far.set(...layout[n]); for (const n in spots) place[n] = spots[n][kind === 'wide' ? 2 : 3]; sheet.paint() }
    on.resize()
  }

  const verdicts = ['It passed!', 'Unproven lately', 'Could be luck', 'Behind the market'], w = V(), camera = V(), project = V()
  const api = {
    group, hot, view,
    set: lay, pull(v) { goal = v },
    pick(name) { picked = name; since = 0; if (name === 'board' && !still) { pour = 0; drawn = false } },
    press({ action }) { on.pick(action.part) },
    over(h) { const name = h?.action.part ?? null; if (name !== api.under) { api.under = name; on.over(name) } },
    update(dt, time, info) {
      still = info.still; shape(); since += dt
      // Arriving opens the machine; leaving the screen closes it again.
      const b = info.box, arrive = clamp((info.height - b.top) / info.height)
      if (b.top > info.height * 0.9 || b.bottom < 60) { if (seen) { seen = false; on.away() } } else seen = true
      on.scroll(smooth((arrive - 0.45) / 0.45))
      const pace = still ? 1 : 1 - Math.exp(-2.6 * dt); open += clamp((goal - open) * pace, still ? -1 : -0.75 * dt, still ? 1 : 0.6 * dt); if (Math.abs(goal - open) < 0.0005) open = goal
      const at = name => smooth((open - turns[name][0]) / (turns[name][1] - turns[name][0]))
      shown.value = smooth((open - 0.3) / 0.5)

      // parts
      const owner = picked && spots[picked][0], big = { tokens: 'console', knob: 'console', switch: 'console' }[owner] ?? owner
      for (const p of Object.values(parts)) {
        const k = at(p.name), goes = p.name === big || big === 'board' && (p.name === 'flag' || p.name === 'frame'); p.push = still ? [goes ? 1 : 0, 0] : spring(...p.push, goes && open > 0.7 ? 1 : 0, dt, 60, 13)
        p.g.position.copy(p.home).addScaledVector(p.far, k); const out = p.push[0] * k
        if (big) p.as = big // the flag goes along with its board, and the glass makes room
        const [sx, sy, sz] = p.as === 'board' && p.name === 'frame' ? [-0.2, -0.05, 0.42] : p.as === 'board' && p.name === 'flag' ? [0.1, 0.12, 0.25] : p.name === 'tray' ? [0, 0, 0.55] : p.name === 'console' ? [0, 0.1, 0.25] : p.name === 'flag' ? [0, 0.35, 0.1] : [0.1, 0.12, 0.5], far = kind === 'wide' ? 2 : 1; p.g.position.x += sx * out * far; p.g.position.y += sy * out * far; p.g.position.z += sz * out * far
      }
      // console: tokens, switch and dial rise from their seats
      const lift = at('tokens') * layout.lift
      for (const t of tokens) {
        const on_ = picked === 'tokens', q = on_ && !still ? smooth((since - 0.25 - t.i * 0.16) / 0.9) : 0; t.hop = spring(...t.hop, on_ ? 1 : 0, dt, 90, 12)
        t.g.position.copy(t.home).addScaledVector(normal, lift + t.hop[0] * 0.22 + (still ? 0 : Math.sin(time * 0.9 + t.i * 0.8) * 0.02 * lift)); t.g.quaternion.copy(t.turn); if (q > 0 && q < 1) t.g.quaternion.multiply(turn.setFromAxisAngle(w.set(1, 0, 0), q * Math.PI * 2))
      }
      lids.forEach((l, i) => l.seat.position.copy(l.from).addScaledVector(normal, lift * 0.62 + (picked === (i ? 'switch' : 'dial') ? 0.12 : 0) * parts.console.push[0]))
      const step = Math.floor(since / 1.1)
      dialTurn = spring(...dialTurn, picked === 'dial' && !still ? [1, 2, 1, 0][Math.min(3, step)] ?? 0 : { real: 0, modern: 1, low: 2 }[now.costs], dt, 160, 16); knob.c.quaternion.setFromAxisAngle(yUp, 1.1 - dialTurn[0] * 1.1)
      exitTurn = spring(...exitTurn, picked === 'switch' && !still && step < 4 ? (step + (now.exit ? 0 : 1)) % 2 : now.exit ? 1 : 0, dt, 240, 18); exit.c.quaternion.setFromAxisAngle(w.set(1, 0, 0), exitTurn[0] * 0.9 - 0.45)
      leverTurn = spring(...leverTurn, picked === 'board' && since < 0.45 && !still ? 0.9 : 0, dt, 130, 12); lever.quaternion.setFromAxisAngle(w.set(1, 0, 0), leverTurn[0])

      // the works turn slowly; the balance swings
      if (!still) { wheelTurn += dt * (picked === 'history' ? 3.2 : 1); beat += dt }
      for (const [name, [way, speed]] of Object.entries(wheels)) wheel[name].rotation.z = name === 'Balance' ? Math.sin(beat * 3.4) * 1.1 : way * wheelTurn * speed
      say(picked === 'sign' && !still ? verdicts[Math.floor(since / 1.5) % 4] : 'Skill or luck?')
      lamp.emissiveIntensity = picked === 'sign' ? 1.3 + 0.6 * Math.sin(time * 5) : 0.75

      // board and flag
      flagX = still ? [zone.userData.goal, 0] : spring(...flagX, zone.userData.goal, dt, 60, 13); const x = left + clamp(flagX[0], 0.06, bins - 0.06) * cell
      flag.position.x = x; flag.rotation.y = still ? 0 : Math.sin(time * 1.7) * 0.12; flag.children[0].scale.x = flagX[0] > bins * 0.8 ? -1 : 1; zone.position.x = x; zone.scale.x = -left - x
      if (pour < 9 || !drawn) {
        pour += info.real; balls.forEach((m, i) => { const p = still ? marble(m, 9) : marble(m, pour - m.start); ball.setMatrixAt(i, p ? matrix.makeTranslation(p.x, p.y, p.z) : matrix.makeScale(0, 0, 0)); ball.setColorAt(i, m.beat ? tint.lerpColors(plain, hit, smooth((pour - m.start - 0.6) / 0.3)) : plain) })
        ball.instanceMatrix.needsUpdate = ball.instanceColor.needsUpdate = true; drawn = pour >= 9
      }

      // The shadows are drawn again only while something moves.
      calm = Math.abs(goal - open) > 0.0004 || (picked && (since < 5 || picked === 'history')) || Math.abs(flagX[1]) > 0.02 ? 0 : calm + 1
      if (api.sun) { api.sun.shadow.autoUpdate = false; if (calm < 90 || calm % 240 === 0) api.sun.shadow.needsUpdate = true }

      // lines between the parts
      const line = (i, a, ax, ay, az, c, cx, cy, cz) => link(i, V(ax, ay, az).add(parts[a].g.position).sub(parts[a].home), V(cx, cy, cz).add(parts[c].g.position).sub(parts[c].home))
      let n = 0
      for (const [sx, y] of [[-1.795, 4.42], [1.795, 4.42], [-1.842, 1.66], [1.842, 1.66]]) { const inX = Math.sign(sx) * 1.42, inY = y > 3 ? 4.23 : 1.8; line(n++, 'door', inX, inY, -0.66, 'case', inX, inY, -0.7); line(n++, 'case', inX * 1.056, y > 3 ? 4.22 : 1.78, 0, 'works', inX * 1.056, y > 3 ? 4.22 : 1.78, -0.66); line(n++, 'works', inX * 1.056, y > 3 ? 4.22 : 1.78, -0.52, 'board', inX * 1.056, y > 3 ? 4.22 : 1.78, -0.08); line(n++, 'board', Math.sign(sx) * 1.5, y > 3 ? 4.45 : 1.62, 0, 'frame', Math.sign(sx) * 1.5, y > 3 ? 4.45 : 1.62, 0.3) }
      line(n++, 'case', -1.6, 4.84, 0.1, 'crown', -1.6, 4.62, 0.1); line(n++, 'case', 1.6, 4.84, 0.1, 'crown', 1.6, 4.62, 0.1); line(n++, 'case', 0, 4.7, 0.14, 'hopper', 0, 4.65, 0.14)
      for (let i = 0; i < 4; i++) { const t = tokens[i]; link(n++, w.copy(t.home).add(parts.console.g.position).clone(), camera.copy(t.g.position).add(parts.console.g.position)) }
      line(n++, 'sign', 0, 4.98, 0.5, 'crown', 0, 4.98, 0.5)
      wires.count = n; wires.instanceMatrix.needsUpdate = true

      // camera: from the closed machine to the whole exhibit, and a little closer to a picked part
      const k = smooth(open / 0.85), near = picked && open > 0.7 ? 1 : 0; zoom = still ? near : ease(zoom, near, 2.6, dt)
      if (big) { w.copy(parts[big].home).add(parts[big].far); if (still) focus.copy(w); else focus.lerp(w, 1 - Math.exp(-2.6 * dt)) }
      const v = layout.view, close = 1 - zoom * (kind === 'wide' ? 0.12 : 0.02) * k
      for (let i = 0; i < 3; i++) view.look[i] = mix(mix(closed.look[i], v.look[i], k), focus.getComponent(i), kind === 'wide' ? zoom * 0.12 * k : 0)
      view.tall = mix(closed.tall, v.tall, k) * close; view.wide = mix(closed.wide, v.wide, k) * close; view.yaw = mix(closed.yaw, v.yaw, k); view.pitch = mix(closed.pitch, v.pitch, k)

      // the buttons follow their parts
      if (api.camera && kind) {
        const area = stage.getBoundingClientRect(), all = [], wd = document.documentElement.clientWidth, hd = document.getElementById('world').clientHeight, ready = smooth((open - 0.62) / 0.3)
        for (const [name, [part, off]] of Object.entries(spots)) {
          if (part === 'tokens') project.set(...off).applyQuaternion(tokens[0].g.quaternion).add(tokens[0].g.position).add(parts.console.g.position); else if (part === 'knob' || part === 'switch') project.set(...off).applyQuaternion((part === 'knob' ? knob : exit).seat.quaternion).add((part === 'knob' ? knob : exit).seat.position).add(parts.console.g.position)
          else project.set(...off).add(parts[part].g.position); if (part === 'flag') project.x += x
          project.project(api.camera); all.push([name, [(project.x + 1) / 2 * wd - area.left, (1 - project.y) / 2 * hd - area.top, ready]])
        }
        on.place(all.map(([name, p]) => [name, p]), place)
      }
    },
    night(dark) { night.value = dark ? 1 : 0; api.sun.position.set(view.look[0] - 4, 15, 7.5); api.sun.shadow.radius = 8; api.ground.material.opacity = dark ? 0.5 : 0.24; lamp.emissiveIntensity = dark ? 1.4 : 0.75 },
    busy: () => Math.abs(goal - open) > 0.001 || pour < 6
  }
  say('Skill or luck?'); lay(state); shape(); flagX = [zone.userData.goal, 0]; say('Skill or luck?')
  return api
}
