// Shared pieces for every 3D scene: the studio light, colours, model loading and small helpers.
import * as T from './three.js'
export { random } from './random.js'

export { T }
export const colours = { sky: '#62bdec', night: '#0f2c47', ink: '#10223a', cream: '#fdfbf5', orange: '#ff6a13', brass: '#e9b44c', r: '#ff6a13', c: '#ffc53d', p: '#2f9e6e', q: '#7c8cf8' }

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const mix = (a, b, t) => a + (b - a) * t
export const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t) }
export const backOut = t => { t = clamp(t) - 1; return 1 + 2.2 * t ** 3 + 1.2 * t ** 2 }
/** Moves a value towards its goal at a speed that does not depend on the frame rate. */
export const ease = (from, to, speed, dt) => mix(from, to, 1 - Math.exp(-speed * dt))
/** A damped spring: returns the new [value, speed]. */
export function spring(value, speed, goal, dt, stiffness = 170, damping = 16) {
  for (let left = Math.min(dt, 0.05); left > 0; left -= 1 / 240) {
    const step = Math.min(left, 1 / 240)
    speed += ((goal - value) * stiffness - speed * damping) * step
    value += speed * step
  }
  return [value, speed]
}
/** Every metal in the scenes. Metal only looks like metal next to dark things, so it reflects a room of its own. */
export const metals = new Set()
/** The room that glossy surfaces reflect: big soft lamps in a sky-blue studio. Nothing here is downloaded.
 * With `warm`: the room for metal, cream above, brown below, with black panels that draw crisp dark bands. */
export function studio(renderer, night, warm) {
  const room = new T.Scene(), glow = (w, h, power, colour, at, look = [0, 1, 0]) => {
    const lamp = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(colour).multiplyScalar(power), side: T.DoubleSide }))
    lamp.position.set(...at); lamp.lookAt(...look); room.add(lamp)
  }
  const k = night ? 0.32 : 1
  room.add(new T.Mesh(new T.SphereGeometry(20, 32, 16), new T.ShaderMaterial({
    side: T.BackSide,
    uniforms: { up: { value: new T.Color(warm ? night ? '#5d5a58' : '#fff6e6' : night ? '#1b3c5e' : '#d9f1fd') }, mid: { value: new T.Color(warm ? night ? '#2b2a30' : '#c9bfae' : night ? '#0f2c47' : '#8fd0f2') }, down: { value: new T.Color(warm ? night ? '#0c0b0e' : '#41372e' : night ? '#081a2c' : '#4fa9d8') } },
    vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 up,mid,down;varying vec3 p;void main(){gl_FragColor=vec4(p.y>0.?mix(mid,up,smoothstep(0.,.8,p.y)):mix(mid,down,smoothstep(0.,.5,-p.y)),1.);}'
  })))
  glow(9, 6, 7 * k, '#fff4e4', [-8, 9, 8])       // key, upper left
  glow(3, 11, 4.5 * k, '#ffffff', [10, 4, 5])    // tall strip, right
  glow(14, 2.5, 3 * k, '#ffffff', [0, 12, -4])   // top strip
  glow(2.2, 8, 3 * k, '#ffffff', [-11, 3, -2])   // edge light, left
  if (warm) for (const [w, h, at] of [[2.6, 14, [-3.5, 3, 9]], [2.2, 14, [6, 3, 8.5]], [20, 1.6, [0, 4.6, 10]], [3, 12, [-12, 4, 3]]]) glow(w, h, 0.02, '#1a1410', at)
  const maker = new T.PMREMGenerator(renderer), map = maker.fromScene(room, 0.02).texture
  maker.dispose()
  room.traverse(o => { o.geometry?.dispose(); o.material?.dispose() })
  return map
}

const loader = new T.GLTFLoader()
const files = new Map()
function polish(m) {
  if (m.name === 'Brass') { m.metalness = 1; m.color.set('#ffc766'); m.roughness = 0.2 }
  if (m.name === 'Steel') { m.color.set('#f2f5f8'); m.roughness = 0.1 }
  if (m.metalness > 0.9) metals.add(m)
}
/** A point without a direction turns black on screen. Give it the average direction of its faces. */
function mend(geometry) {
  const n = geometry.attributes.normal, v = new T.Vector3(), bad = []
  for (let i = 0; i < n.count; i++) if (!(v.fromBufferAttribute(n, i).lengthSq() > 0.25)) bad.push(i)
  if (!bad.length) return
  const fresh = new T.BufferGeometry(); fresh.setAttribute('position', geometry.attributes.position); fresh.setIndex(geometry.index); fresh.computeVertexNormals()
  for (const i of bad) { v.fromBufferAttribute(fresh.attributes.normal, i); if (v.lengthSq() < 0.25) v.set(0, 0, 1); n.setXYZ(i, v.x, v.y, v.z) }
}
export function model(name) {
  if (!files.has(name)) files.set(name, loader.loadAsync(`/3d/models/${name}.glb`).then(f => { f.scene.traverse(o => { if (o.isMesh) { mend(o.geometry); polish(o.material) } }); return f.scene }))
  return files.get(name)
}

/** Text drawn on a canvas, for signs inside the scene. The same words are always in the page too. */
export function sign(width, height, draw) {
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height
  const texture = new T.CanvasTexture(canvas); texture.colorSpace = T.SRGBColorSpace; texture.anisotropy = 8
  const paint = (...args) => { const c = canvas.getContext('2d'); c.clearRect(0, 0, width, height); draw(c, width, height, ...args); texture.needsUpdate = true }
  return { texture, paint }
}

export const enamel = (colour, more) => new T.MeshPhysicalMaterial({ color: colour, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12, ...more })
export const metal = (colour, more) => { const m = new T.MeshStandardMaterial({ color: colour, metalness: 1, roughness: 0.28, ...more }); metals.add(m); return m }
/** A small label that floats in a scene. The same words are always in the page too. */
export function pill(width, height, ink = '#10223a', paper = '#ffffff') {
  const s = sign(Math.round(width * 420), Math.round(height * 420), (c, w, h, big, small) => {
    c.fillStyle = paper; c.beginPath(); c.roundRect(2, 2, w - 4, h - 4, h * 0.34); c.fill(); c.fillStyle = ink; c.textBaseline = 'middle'
    if (!small) { c.textAlign = 'center'; c.font = `600 ${h * 0.56}px Outfit, sans-serif`; return c.fillText(big, w / 2, h * 0.54) }
    c.textAlign = 'center'; c.font = `600 ${h * 0.5}px Outfit, sans-serif`; c.fillText(big, w / 2, h * 0.33); c.font = `600 ${h * 0.27}px Outfit, sans-serif`; c.fillText(small, w / 2, h * 0.75)
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(width, height), new T.MeshBasicMaterial({ map: s.texture, transparent: true, depthWrite: false, toneMapped: false }))
  mesh.renderOrder = 6
  return { mesh, paint: s.paint }
}
export const shadows = (object, cast = true, receive = true) => { object.traverse(o => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = receive } }); return object }
