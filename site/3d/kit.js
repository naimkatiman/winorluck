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
/** The room that glossy surfaces reflect: big soft lamps in a sky-blue studio. Nothing here is downloaded. */
export function studio(renderer, night) {
  const room = new T.Scene(), glow = (w, h, power, colour, at, look = [0, 1, 0]) => {
    const lamp = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(colour).multiplyScalar(power), side: T.DoubleSide }))
    lamp.position.set(...at); lamp.lookAt(...look); room.add(lamp)
  }
  const k = night ? 0.32 : 1
  room.add(new T.Mesh(new T.SphereGeometry(20, 32, 16), new T.ShaderMaterial({
    side: T.BackSide,
    uniforms: { up: { value: new T.Color(night ? '#1b3c5e' : '#d9f1fd') }, mid: { value: new T.Color(night ? '#0f2c47' : '#8fd0f2') }, down: { value: new T.Color(night ? '#081a2c' : '#4fa9d8') } },
    vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 up,mid,down;varying vec3 p;void main(){gl_FragColor=vec4(p.y>0.?mix(mid,up,smoothstep(0.,.8,p.y)):mix(mid,down,smoothstep(0.,.5,-p.y)),1.);}'
  })))
  glow(9, 6, 7 * k, '#fff4e4', [-8, 9, 8])       // key, upper left
  glow(3, 11, 4.5 * k, '#ffffff', [10, 4, 5])    // tall strip, right
  glow(14, 2.5, 3 * k, '#ffffff', [0, 12, -4])   // top strip
  glow(2.2, 8, 3 * k, '#ffffff', [-11, 3, -2])   // edge light, left
  const maker = new T.PMREMGenerator(renderer), map = maker.fromScene(room, 0.02).texture
  maker.dispose()
  room.traverse(o => { o.geometry?.dispose(); o.material?.dispose() })
  return map
}

const loader = new T.GLTFLoader()
const files = new Map()
/** A point without a direction turns black on screen. Give it the average direction of its faces. */
function mend(geometry) {
  const n = geometry.attributes.normal, v = new T.Vector3(), bad = []
  for (let i = 0; i < n.count; i++) if (!(v.fromBufferAttribute(n, i).lengthSq() > 0.25)) bad.push(i)
  if (!bad.length) return
  const fresh = new T.BufferGeometry(); fresh.setAttribute('position', geometry.attributes.position); fresh.setIndex(geometry.index); fresh.computeVertexNormals()
  for (const i of bad) { v.fromBufferAttribute(fresh.attributes.normal, i); if (v.lengthSq() < 0.25) v.set(0, 0, 1); n.setXYZ(i, v.x, v.y, v.z) }
}
export function model(name) {
  if (!files.has(name)) files.set(name, loader.loadAsync(`/3d/models/${name}.glb`).then(f => { f.scene.traverse(o => { if (o.isMesh) mend(o.geometry) }); return f.scene }))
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
export const metal = (colour, more) => new T.MeshStandardMaterial({ color: colour, metalness: 1, roughness: 0.28, ...more })
export const shadows = (object, cast = true, receive = true) => { object.traverse(o => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = receive } }); return object }
