// Shared pieces for every 3D scene: the studio light, colours, model loading and small helpers.
import * as T from './three.js'
import './film.js'
import { clamp, mix } from './math.js'
export { random } from './random.js'
export { clamp, mix }

export { T }
export const colours = { sky: '#62bdec', night: '#0f2c47', ink: '#10223a', cream: '#fdfbf5', orange: '#ff6a13', brass: '#e9b44c', r: '#ff6a13', c: '#ffc53d', p: '#2f9e6e', q: '#7c8cf8' }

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
/** Every metal in the scenes. Metal only looks like metal next to dark things, so its room has darker walls. */
export const metals = new Set()
/** The studio that every surface reflects: one large softbox upper left, a tall thin strip on the right, black flags
 * between them and light that comes back blue from the floor. Nothing here is downloaded.
 * With `metal`: the same lamps and flags in the same places, before walls that fall off into the dark. */
export function studio(renderer, night, metal) {
  const room = new T.Scene(), k = night ? metal ? 0.42 : 0.3 : 1
  const panel = (w, h, power, colour, at, look = [0, 1, 0], soft = 0.22) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.ShaderMaterial({
      side: T.DoubleSide, transparent: true, depthWrite: false, uniforms: { hue: { value: new T.Color(colour).multiplyScalar(power) }, soft: { value: new T.Vector2(soft, soft * w / h) } },
      vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 u;uniform vec3 hue;uniform vec2 soft;void main(){vec2 e=smoothstep(vec2(0.),soft,min(u,1.-u));gl_FragColor=vec4(hue,e.x*e.y);}'
    }))
    m.position.set(...at); m.lookAt(...look); room.add(m)
  }
  const walls = metal ? night ? ['#7c8394', '#3e4654', '#1a1c24', '#2a4058'] : ['#fff4e2', '#d3bfa4', '#6e4d33', '#8a949a'] : night ? ['#1c3f63', '#0e2a45', '#081a2c', '#0a2136'] : ['#b4daf0', '#5da6d0', '#2f7cae', '#3f97c9']
  const [up, mid, low, down] = walls.map(c => new T.Color(c))
  room.add(new T.Mesh(new T.SphereGeometry(20, 32, 24), new T.ShaderMaterial({
    side: T.BackSide, uniforms: { up: { value: up }, mid: { value: mid }, low: { value: low }, down: { value: down } },
    vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform vec3 up,mid,low,down;varying vec3 p;void main(){vec3 c=p.y>0.?mix(mid,up,smoothstep(.05,.85,p.y)):mix(low,down,smoothstep(.12,.75,-p.y));c=mix(low,c,smoothstep(0.,.1,abs(p.y+.02)));gl_FragColor=vec4(c,1.);}'
  })))
  // Black flags first: they give every shiny edge something dark to stand against.
  panel(metal ? 2.4 : 4.5, 15, 0.02, '#0e1420', [1.5, 5, 11.5]); panel(3, 14, 0.02, '#0e1420', [-12, 4, 1])
  if (metal) { panel(3, 14, 0.02, '#120e0c', [12, 4, -1]); panel(7, 3.4, 2.4 * k, '#fff6ea', [6.5, 7.5, 11], undefined, 0.3) } // and a white card in front
  panel(9, 6.5, 14 * k, '#ffeed6', [-8, 8.5, 7], undefined, 0.1)     // the softbox, upper left
  panel(1.3, 12, 11 * k, '#f4faff', [10.5, 4.5, 4.5], undefined, 0.3) // tall strip, right
  panel(13, 2, 3.2 * k, '#ffffff', [1, 12, -5], undefined, 0.3)       // over the back edge
  panel(1.6, 9, 5 * k, '#d8f0ff', [9, 4, -9], undefined, 0.3)         // cool light from behind
  panel(1.7, 11, 6 * k, '#fffaf2', [-4.8, 2.6, 10.6], [0.6, 1, 0], 0.5) // a tall lamp beside the camera: the sheen across flat glossy fronts
  panel(5, 4, 5 * k, '#fff8ee', [-4, 12.5, 1.5], undefined, 0.45)     // and one overhead, for everything that lies flat
  const maker = new T.PMREMGenerator(renderer), map = maker.fromScene(room, 0.012).texture
  maker.dispose()
  room.traverse(o => { o.geometry?.dispose(); o.material?.dispose() })
  return map
}

const loader = new T.GLTFLoader()
const files = new Map()
function polish(m) {
  if (m.name === 'Brass') { m.metalness = 1; m.color.set('#ffc76c'); m.roughness = 0.18 }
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
