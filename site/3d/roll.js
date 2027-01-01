// The long roll: one orange marble that follows the visitor from the machine's tray down the whole page into a cup.
// The rails hang in front of the page's sky, in pixels of the page. The page scrolls; the marble hurries after it.
import { T, backOut, clamp, colours, ease, enamel, metal, mix, model, random, shadows, sign, smooth, spring } from './kit.js'
import { AIR, RAIL, bowl, course, heap, lean, peak, schedule } from './roll-path.js'
import { sound } from './sound.js'

const plans = [
  { id: 'ride', toy: 'bell', lane: 'helix', spot: 0.42 }, { id: 'guess', toy: 'seesaw', lane: 'bars', spot: 0.5 }, { id: 'all', toy: 'flags', lane: 'tube', spot: 0.42 },
  { id: 'best', toy: null, lane: 'funnel', spot: 0.5 }, { id: 'scoreboard', toy: 'loop', lane: 'bars', spot: 0.55 }, { id: 'how', toy: 'gears', lane: 'helix', spot: 0.5 }, { id: 'end', toy: 'lamp', spot: 0.62 }
]
const above = Math.tan(16 * Math.PI / 180), far = 1 / (2 * Math.tan(8 * Math.PI / 180)) // seen from a little above, with a long lens
const gauge = 0.68, wire = 0.165, under = Math.sqrt((1 + wire) ** 2 - gauge ** 2) // in marble radii
const four = [colours.orange, colours.c, colours.p, colours.q]

export async function createRoll(world, on) {
  const tokens = await model('tokens')
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(), root = new T.Group(); scene.add(root)
  const sun = new T.DirectionalLight('#fff3df', 2.75), fill = new T.HemisphereLight('#dff3ff', '#5aa9d6', 0.12), rim = new T.DirectionalLight('#ffd2a1', 1.3)
  sun.castShadow = true; sun.shadow.radius = 5; sun.shadow.bias = -0.0008; scene.add(sun, sun.target, fill, rim, rim.target)
  const shade = new T.ShadowMaterial({ color: '#0b3f66', opacity: 0.24 }), skyEnds = { value: new T.Vector2(0, 1) }, floorEnds = { value: new T.Vector2(-420, -160) }, floorShade = new T.ShadowMaterial({ color: '#0b3f66', opacity: 0.34 })
  // The shadow on the sky fades out before the last stage, and the shadow on its floor fades out at the back.
  for (const [material, ends, c] of [[shade, skyEnds, 'y'], [floorShade, floorEnds, 'z']]) { material.customProgramCacheKey = () => 'roll-' + c; material.onBeforeCompile = s => {
    s.uniforms.ends = ends; s.vertexShader = 'varying float high;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nhigh=(modelMatrix*vec4(position,1.)).' + c + ';')
    s.fragmentShader = 'uniform vec2 ends;varying float high;\n' + s.fragmentShader.replace('#include <tonemapping_fragment>', 'gl_FragColor.a*=smoothstep(ends.x,ends.y,high);\n#include <tonemapping_fragment>')
  } }
  const paint = { brass: metal('#ffc766', { roughness: 0.22 }), chrome: metal('#f2f5f8', { roughness: 0.12 }), cream: enamel(colours.cream), pale: enamel('#8fcdf0'), orange: enamel(colours.orange), navy: enamel('#12355a'), bars: enamel('#ffffff'), bulb: new T.MeshStandardMaterial({ color: '#fff1d6', emissive: '#ffb45e', emissiveIntensity: 0.15, roughness: 0.3 }) }
  const glass = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide,
    vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}',
    fragmentShader: 'varying vec3 n,v;void main(){vec3 a=normalize(n),b=normalize(v);if(!gl_FrontFacing)a=-a;float e=pow(1.-abs(dot(a,b)),2.2);float s=smoothstep(.9,.96,dot(a,normalize(vec3(-.62,.1,.72))));float w=smoothstep(.93,.97,dot(a,normalize(vec3(.72,.1,.6))))*.3;gl_FragColor=vec4(mix(vec3(.82,.94,1.),vec3(1.),s),clamp(.07+e*.7+s*.62+w,0.,1.));}'
  })
  // What the glass of the bowl mirrors: the lamps of the studio, added to what lies behind it.
  const gleam = new T.MeshStandardMaterial({ color: '#ffffff', metalness: 1, roughness: 0.05, transparent: true, opacity: 0.2, blending: T.AdditiveBlending, depthWrite: false })
  const thick = new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: glass.vertexShader, fragmentShader: 'varying vec3 n,v;void main(){float e=1.-abs(dot(normalize(n),normalize(v)));gl_FragColor=vec4(mix(vec3(.55,.83,.98),vec3(1.),smoothstep(.55,.95,e)),.03+.8*pow(e,3.4));}' })
  const fixed = new Set([...Object.values(paint), glass, gleam, thick, shade, floorShade])
  const matrix = new T.Matrix4(), at = new T.Vector3(), turn = new T.Quaternion(), size = new T.Vector3(), one = new T.Vector3(1, 1, 1), xAxis = new T.Vector3(1, 0, 0), zAxis = new T.Vector3(0, 0, 1), axis = new T.Vector3(), tint = new T.Color()

  // ---- shapes, one marble radius = 1
  const turned = (points, n = 28) => new T.LatheGeometry(points.map(p => new T.Vector2(...p)), n)
  const shape = {
    mount: turned([[0, 0], [0.78, 0], [0.82, 0.08], [0.78, 0.3], [0.62, 0.42], [0, 0.44]], 24).rotateX(Math.PI / 2),
    stem: new T.CylinderGeometry(0.13, 0.13, 1, 10).rotateX(Math.PI / 2).translate(0, 0, 0.5), // from the wall forwards
    bar: new T.RoundedBoxGeometry(2.9, 0.5, 2, 4, 0.22), collar: turned([[1.24, -0.32], [1.42, -0.3], [1.5, -0.2], [1.5, 0.2], [1.42, 0.3], [1.24, 0.32]], 28),
    ball: new T.SphereGeometry(1, 40, 28), knob: new T.SphereGeometry(0.55, 20, 14), pole: new T.CylinderGeometry(0.2, 0.2, 1, 14), tube: new T.CylinderGeometry(1.24, 1.24, 1, 36, 1, true), pearl: new T.SphereGeometry(1, 16, 12)
  }
  const mesh = (geometry, material, parent, x = 0, y = 0, z = 0) => { const m = new T.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m }

  // ---- the marble
  const skin = sign(1024, 512, (c, w, h) => {
    c.fillStyle = '#ff6a13'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff3e2'; c.lineWidth = h * 0.15; c.beginPath()
    for (let i = -10; i <= 74; i++) c.lineTo(i / 64 * w, h * (0.5 + 0.2 * Math.sin(i / 64 * 2 * Math.PI))); c.stroke()
  }); skin.paint()
  const marble = new T.Mesh(shape.ball, new T.MeshPhysicalMaterial({ map: skin.texture, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.03 })); marble.castShadow = true; scene.add(marble)

  // ---- state
  let way = null, plan = null, stage = null, R = 11, W = 0, H = 0, wall = 0, narrow = false, u = null, v = 0, lift = null, slip = new T.Vector3(), key = '', stale = true, toys = [], moving = [], glow = 0, cheer = 0, arrived = false, dark = false, checked = 0
  const rest = [-0.86, 0.27, 1.34] // the marble in the machine's tray
  const box = e => { const b = e.getBoundingClientRect(), s = scrollY; return { top: b.top + s, bottom: b.bottom + s, left: b.left, right: b.right, width: b.width, height: b.height } }
  const sections = ['try', ...plans.map(p => p.id)].map(id => document.getElementById(id)), cupBox = document.querySelector('#end [data-stage]'), picks = [...document.querySelectorAll('#end [data-idea]')], title = document.querySelector('#end h2'), kept = new Map()
  new ResizeObserver(() => { stale = true }).observe(document.querySelector('main')); addEventListener('resize', () => { stale = true })

  /** Where the marble lies in the tray while the page is at the top. */
  function trayAt() {
    const w = world.view('machine'), b = box(document.getElementById('stage')), k = Math.min(b.height / w.tall, b.width / w.wide), [x, y, z] = rest.map((c, i) => c - w.look[i]), cy = Math.cos(w.yaw), sy = Math.sin(w.yaw), cp = Math.cos(w.pitch), sp = Math.sin(w.pitch)
    const top = Math.min(b.top, Math.max(0, box(sections[0]).bottom - b.height - 10))
    return [b.left + b.width / 2 + (x * cy - z * sy) * k, top + b.height / 2 - (-x * sy * sp + y * cp - z * cy * sp) * k]
  }

  // ---- building
  /** The two rails with their cross pieces, for the points a to b. */
  function rails(a, b) {
    const { pts, side, up, way: ahead, along } = way, position = [], normal = [], index = [], n = 7, list = []
    let lastD = null
    for (let i = a; i <= b; i++) { // straight parts need few points
      const d = [ahead[i * 3], ahead[i * 3 + 1], ahead[i * 3 + 2]]
      if (i === a || i === b || lastD[0] * d[0] + lastD[1] * d[1] + lastD[2] * d[2] < 0.992 || along[i] - along[list.at(-1)] > R * 5) { list.push(i); lastD = d }
    }
    const ring = (x, y, z, sx, sy, sz, ux, uy, uz, r) => { for (let j = 0; j < n; j++) { const f = j / n * 2 * Math.PI, c = Math.cos(f), s = Math.sin(f), nx = sx * c + ux * s, ny = sy * c + uy * s, nz = sz * c + uz * s; position.push(x + nx * r, y + ny * r, z + nz * r); normal.push(nx, ny, nz) } }
    const join = (p, q) => { for (let j = 0; j < n; j++) { const k = (j + 1) % n; index.push(p + j, q + j, p + k, q + j, q + k, p + k) } }
    for (const s of [-1, 1]) list.forEach((i, k) => {
      const j = i * 3; ring(pts[i][0] + (side[j] * s * gauge - up[j] * under) * R, -pts[i][1] + (side[j + 1] * s * gauge - up[j + 1] * under) * R, pts[i][2] + (side[j + 2] * s * gauge - up[j + 2] * under) * R, side[j], side[j + 1], side[j + 2], up[j], up[j + 1], up[j + 2], wire * R)
      if (k) { const p = position.length / 3 - 2 * n; join(p, p + n) }
    })
    for (let i = a + 2, next = along[a + 2] + R; i < b - 1; i++) if (along[i] >= next) {
      next = along[i] + R * 3.4; const j = i * 3, p = position.length / 3
      for (const s of [-1, 1]) ring(pts[i][0] + (side[j] * s * gauge - up[j] * (under + 0.12)) * R, -pts[i][1] + (side[j + 1] * s * gauge - up[j + 1] * (under + 0.12)) * R, pts[i][2] + (side[j + 2] * s * gauge - up[j + 2] * (under + 0.12)) * R, ahead[j], ahead[j + 1], ahead[j + 2], up[j], up[j + 1], up[j + 2], wire * R * 0.8)
      join(p, p + n)
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(position, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3)); g.setIndex(index); return g
  }
  const many = (geometry, material, list, parent, each, split) => {
    if (!list.length) return null
    if (split) { // one group per screen, so that only what is near gets drawn
      const groups = new Map(); for (const p of list) { each(p); const k = Math.floor(at.y / 900); groups.set(k, [...groups.get(k) ?? [], p]) }
      for (const some of groups.values()) many(geometry, material, some, parent, each); return null
    }
    const m = new T.InstancedMesh(geometry, material, list.length); list.forEach((p, i) => { each(p, i, m); m.setMatrixAt(i, matrix.compose(at, turn, size)) }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); parent.add(m); return m
  }
  const holder = (parent, x, y, z) => { // a rod from the wall to a toy, in marble radii
    const w = z + wall / R; const s = mesh(shape.stem, paint.brass, parent, x, y, -wall / R); s.scale.z = w; mesh(shape.mount, paint.pale, parent, x, y, -wall / R)
  }

  const makers = {
    bell(g, m) {
      const arm = new T.Group(); arm.position.set(0, 4.9, 0); g.add(arm); holder(g, 0, 4.9, 0); mesh(shape.knob, paint.orange, g, 0, 4.9, 0.1)
      mesh(turned([[0, -1.1], [0.42, -1.15], [0.72, -1.5], [0.86, -2.3], [1.05, -3.1], [1.42, -3.62], [1.44, -3.78], [1.3, -3.76], [0.9, -3.1], [0.6, -1.6], [0, -1.4]], 36), paint.brass, arm); mesh(new T.CylinderGeometry(0.12, 0.12, 1.2, 10), paint.brass, arm, 0, -0.6); mesh(new T.SphereGeometry(0.36, 16, 12), paint.brass, arm, 0, -3.7)
      let a = [0, 0]
      return { reach: 1.4, hit(speed) { a[1] = clamp(speed / R * 0.9, -13, 13) || 4; sound('bell') }, update(dt) { a = spring(...a, 0, dt, 60, 2.2); arm.rotation.z = clamp(a[0], -1.1, 1.1) } }
    },
    flags(g, m) {
      const flags = [-1, 0, 1].map(i => {
        const f = new T.Group(), s = new T.Shape(), c = [colours.orange, colours.c, colours.p][i + 1]; f.position.set(i * 6 * m.dir, -0.9, -2); g.add(f)
        s.moveTo(0, 0); s.lineTo(2.7, -0.95); s.lineTo(0, -1.9)
        mesh(new T.CylinderGeometry(0.13, 0.13, 5.4, 12), paint.brass, f, 0, 2.7); mesh(new T.SphereGeometry(0.3, 14, 10), paint.brass, f, 0, 5.5)
        mesh(new T.ExtrudeGeometry(s, { depth: 0.12, bevelThickness: 0.09, bevelSize: 0.09, bevelSegments: 3 }), enamel(c), f, 0.18, 5.1, -0.06); holder(g, f.position.x, -0.9, -2)
        return { f, i, up: null, a: [1.5, 0] }
      })
      return { reach: 0, update(dt, near) { for (const x of flags) { const yes = near > x.i * 6 * R; if (x.up !== null && yes !== x.up) sound('flap', { n: x.i + 1 }); x.up = yes; x.a = spring(...x.a, yes ? 0 : 1.5, dt, 150, 9); x.f.rotation.x = -Math.min(1.5, x.a[0]) } } }
    },
    seesaw(g, m) {
      const L = m.L / R, plank = new T.Group(); g.add(plank)
      for (const s of [-1, 1]) mesh(new T.CylinderGeometry(wire, wire, 2 * L - 0.5, 10).rotateZ(Math.PI / 2), paint.brass, plank, 0, -under, s * gauge)
      mesh(new T.RoundedBoxGeometry(2 * L - 1.6, 0.42, 2.1, 4, 0.2), paint.orange, plank, 0, -under - 0.42); for (const s of [-1, 1]) mesh(new T.RoundedBoxGeometry(0.5, 0.6, 2.3, 3, 0.18), paint.cream, plank, s * (L - 0.7), -under - 0.36)
      const s = new T.Shape(); s.moveTo(-1.5, -3); s.lineTo(1.5, -3); s.lineTo(0.35, -0.3); s.lineTo(-0.35, -0.3)
      mesh(new T.ExtrudeGeometry(s, { depth: 1.3, bevelThickness: 0.2, bevelSize: 0.2, bevelSegments: 4 }), paint.cream, g, 0, -under - 0.7, -0.65); mesh(new T.CylinderGeometry(0.42, 0.42, 2.3, 18).rotateX(Math.PI / 2), paint.brass, g, 0, -under - 1.05); holder(g, 0, -under - 2.7, -0.6)
      let a = [lean(-1), 0], was = 0
      return { reach: 0, update(dt, near, marked) {
        const q = (along(way.along, u) - m.mid) / m.L, on = Math.abs(q) < 1.04, goal = on ? lean(clamp(q, -1, 1)) : lean(-1)
        a = on ? [ease(a[0], goal, 40, dt), 0] : spring(...a, goal, dt, 90, 6); plank.rotation.z = Math.atan(a[0]) * m.dir
        const side = Math.sign(q - 0.1); if (on && was && side !== was) sound('clack'); was = side
      } }
    },
    loop(g, m) {
      const wheel = new T.Group(); wheel.position.set(0, 3.1, 0); g.add(wheel); holder(g, 0, 3.1, -0.4)
      mesh(new T.TorusGeometry(1.02, 0.14, 10, 40), paint.brass, wheel); for (let i = 0; i < 3; i++) { const s = mesh(new T.CylinderGeometry(0.1, 0.1, 2.5, 10), paint.brass, wheel); s.rotation.z = i * Math.PI / 3 } for (let i = 0; i < 6; i++) mesh(new T.SphereGeometry(0.23, 14, 10), paint.orange, wheel, Math.cos(i * Math.PI / 3) * 1.3, Math.sin(i * Math.PI / 3) * 1.3); mesh(shape.knob, paint.cream, wheel)
      let spin = 0
      return { reach: 8, hit() { sound('loop') }, update(dt, near) { if (Math.abs(near) < Math.PI * m.r * 1.1) spin = ease(spin, -m.dir * v / m.r, 12, dt); spin *= Math.exp(-0.9 * dt); wheel.rotation.z += spin * dt } }
    },
    gears(g, m) {
      const cog = (r, teeth, material, hub) => { const s = new T.Shape(); for (let i = 0; i < teeth; i++) for (const [k, d] of [[-0.3, -0.42], [-0.17, 0.42], [0.17, 0.42], [0.3, -0.42]]) { const a = (i + k) / teeth * 2 * Math.PI, q = r + d; i || k > -0.3 ? s.lineTo(Math.cos(a) * q, Math.sin(a) * q) : s.moveTo(Math.cos(a) * q, Math.sin(a) * q) }
        const w = new T.Group(); mesh(new T.ExtrudeGeometry(s, { depth: 0.6, bevelThickness: 0.1, bevelSize: 0.1, bevelSegments: 3 }), material, w, 0, 0, -0.3); mesh(turned([[0, 0], [r * 0.52, 0], [r * 0.52, 0.2], [r * 0.4, 0.3], [0, 0.3]], 32).rotateX(Math.PI / 2), hub, w, 0, 0, 0.38); mesh(new T.SphereGeometry(0.3, 16, 12), paint.brass, w, 0, 0, 0.8); g.add(w); return w }
      const a = cog(2.15, 12, paint.brass, paint.cream), b = cog(1.43, 8, paint.orange, paint.navy); a.position.set(0, 3.1, -0.1); b.position.set(m.dir * 3.5, 3.75, -0.1); holder(g, 0, 3.1, -0.4); holder(g, m.dir * 3.5, 3.75, -0.4)
      let angle = 0, spin = 0
      return { reach: 1.5, hit() { sound('gears') }, update(dt, near) { spin = Math.abs(near) < R * 2.4 && Math.abs(v) > 20 ? ease(spin, m.dir * v / (R * 2.15), 30, dt) : spin * Math.exp(-0.8 * dt); angle += spin * dt; a.rotation.z = angle; b.rotation.z = -angle * 12 / 8 + 0.2 } }
    },
    lamp(g, m) {
      holder(g, 0, 6.3, -0.2); mesh(new T.CylinderGeometry(0.12, 0.12, 1.3, 10), paint.brass, g, 0, 5.7)
      mesh(turned([[0, 5.4], [0.5, 5.35], [0.8, 4.9], [2, 3.6], [2.05, 3.42], [1.9, 3.46], [0.7, 4.6], [0, 4.7]], 36), paint.orange, g); const bulb = paint.bulb; mesh(new T.SphereGeometry(0.72, 20, 14), bulb, g, 0, 3.75).castShadow = false
      const beam = new T.Mesh(new T.PlaneGeometry(16, 13).translate(0, -1, 0), new T.MeshBasicMaterial({ map: halo.texture, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0 })); beam.position.set(0, 2.6, -wall / R + 0.4); g.add(beam)
      let lit = 0, was = null
      return { reach: 0, update(dt, near) { const yes = near > 0; if (was !== null && was !== yes) sound('lamp'); was = yes; lit = ease(lit, yes ? 1 : 0, 9, dt); bulb.emissiveIntensity = 0.15 + lit * 2.6; beam.material.opacity = lit * (dark ? 0.8 : 0.6) } }
    },
    funnel(g, m) {
      mesh(turned([[1.16, -4.5], [1.16, -3.5], [1.3, -2.7], [1.9, -1.5], [2.5, -0.5], [2.62, -0.2], [2.45, -0.14], [2.3, -0.4], [1.7, -1.5], [1.1, -2.8], [1.02, -3.6], [1.02, -4.5]], 44), paint.cream, g).material.side = T.DoubleSide
      mesh(new T.TorusGeometry(2.55, 0.17, 12, 48).rotateX(Math.PI / 2), paint.orange, g, 0, -0.2); mesh(new T.TorusGeometry(1.18, 0.14, 10, 36).rotateX(Math.PI / 2), paint.brass, g, 0, -4.4); holder(g, 0, -3.4, -1)
      return { reach: 1.2, hit() { sound('swirl') }, update() {} }
    }
  }
  const halo = sign(256, 256, c => { const g = c.createRadialGradient(128, 118, 0, 128, 128, 128); g.addColorStop(0, 'rgba(255,214,150,.95)'); g.addColorStop(0.3, 'rgba(255,190,110,.4)'); g.addColorStop(1, 'rgba(255,170,80,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256) }); halo.paint()
  const blot = sign(256, 256, c => { const g = c.createRadialGradient(128, 128, 20, 128, 128, 128); g.addColorStop(0, 'rgba(5,36,66,.75)'); g.addColorStop(0.55, 'rgba(5,36,66,.42)'); g.addColorStop(1, 'rgba(5,36,66,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 256) }); blot.paint()

  /** The last stage: a round stand with lamps, a glass bowl of marbles, and the four tokens that jump out of it. */
  function finale(c) {
    const g = new T.Group(), k = c.u; g.position.set(c.x, -c.floor, 0); root.add(g)
    const s = new T.Group(); s.scale.setScalar(k); g.add(s)
    mesh(turned([[0, 0], [160, 0], [168, 4], [168, 16], [161, 21], [0, 21]], 72), paint.orange, s); mesh(turned([[158, 20], [160, 24], [160, 54], [153, 62], [0, 63]], 72), paint.cream, s)
    mesh(turned([[161, 26], [163, 27], [163, 47], [161, 48]], 72), paint.navy, s); for (const y of [25.5, 48.5]) mesh(new T.TorusGeometry(162, 1.8, 8, 90).rotateX(Math.PI / 2), paint.brass, s, 0, y)
    const lamps = new T.InstancedMesh(new T.SphereGeometry(4.6, 14, 10), new T.MeshBasicMaterial({ toneMapped: false }), 30); for (let i = 0; i < 30; i++) { const a = i / 30 * 2 * Math.PI; lamps.setMatrixAt(i, matrix.makeTranslation(Math.sin(a) * 163, 37, Math.cos(a) * 163)); lamps.setColorAt(i, tint.set('#caa673')) } s.add(lamps)
    // Every lamp has its own glow.
    const glows = new T.InstancedMesh(new T.PlaneGeometry(38, 38), new T.MeshBasicMaterial({ map: halo.texture, transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }), 30); for (let i = 0; i < 30; i++) { const a = i / 30 * 2 * Math.PI, front = Math.cos(a) > 0.2 ? 1 : 0.0001; glows.setMatrixAt(i, matrix.compose(at.set(Math.sin(a) * 172, 37, Math.cos(a) * 172), turn.setFromAxisAngle(new T.Vector3(0, 1, 0), a), size.setScalar(front))); glows.setColorAt(i, tint.set('#000')) } glows.renderOrder = 3; s.add(glows)
    // The bowl.
    const { r, y: cy, open, q } = bowl
    mesh(turned([[0, 62], [58, 62], [60, 66], [44, 70], [16, 74], [13, 78], [24, 81], [40, 88], [38, 91], [0, 84]], 56), paint.brass, s)
    const round = new T.SphereGeometry(r, 64, 40, 0, 2 * Math.PI, open, Math.PI - open - 0.4); for (const [i, material] of [thick, gleam].entries()) { const m = new T.Mesh(round, material); m.position.y = cy; m.renderOrder = 4 + i; s.add(m) }
    mesh(new T.TorusGeometry(r * Math.sin(open), 3.4, 14, 72).rotateX(Math.PI / 2), paint.brass, s, 0, cy + r * Math.cos(open))
    const lies = heap.map(([x, y, z]) => [x, y + cy, z])
    const pearls = new T.InstancedMesh(shape.pearl, new T.MeshPhysicalMaterial({ color: '#d3dbe2', roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.03 }), lies.length); pearls.castShadow = pearls.receiveShadow = true; s.add(pearls)
    lies.forEach(([x, y, z], i) => { const deep = clamp((y - cy + r) / (r * 1.15)), out = Math.hypot(x, z) / r; pearls.setColorAt(i, tint.setRGB(1, 1, 1).lerp(new T.Color('#5f9fc8'), (1 - deep) * 0.6 + (1 - out) * 0.12 * (1 - deep))) }) // less light reaches the bottom
    // The posts that carry the spiral.
    const spiral = way.parts.find(p => p.type === 'spiral'), posts = []; for (let i = spiral.from + 8, d = 0; i < spiral.to - 4; i++) if (way.along[i] >= d) { d = way.along[i] + (spiral.to - spiral.from) / 7.4 * (way.along[i + 1] - way.along[i]); if (!(way.pts[i][2] > 0 && Math.abs(way.pts[i][0] - c.x) < 104 * k)) posts.push(way.pts[i]) } // none in front of the bowl
    many(shape.pole, paint.chrome, posts, root, ([x, y, z]) => { const foot = -c.floor + 62 * k, head = -y - R * (under + 0.1); at.set(x, (foot + head) / 2, z); turn.identity(); size.set(R * 0.85, head - foot, R * 0.85) })
    many(turned([[0, 0], [0.85, 0], [0.85, 0.2], [0.4, 0.42], [0, 0.42]], 20), paint.brass, posts, root, ([x, , z]) => { at.set(x, -c.floor + 62 * k, z); turn.identity(); size.setScalar(R) })
    const shadow = new T.Mesh(new T.PlaneGeometry(480, 420).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: blot.texture, transparent: true, depthWrite: false, toneMapped: false })); shadow.position.set(14, 0.6, -4); shadow.renderOrder = -1; s.add(shadow)
    // The four ideas jump out and land on the page's own buttons: they choose the next mix.
    const coins = picks.map((button, i) => { const b = box(button), d = b.width, o = new T.Group(), t = shadows(tokens.getObjectByName(`Token_${button.dataset.idea}`).clone(), false); t.position.set(0, 0, 0); t.rotation.set(0, 0, 0); o.add(t); root.add(o); const under = new T.Mesh(new T.PlaneGeometry(1, 0.26), shadow.material); under.renderOrder = -1; root.add(under); return { o, under, button, d, x: b.left + d / 2, y: b.top + d / 2, ...(kept.get(button) ?? { t: 0, in: [1, 0], turn: [0, 0] }) } })
    const seen = [arrived ? 1 : 0, 0], tags = [['Skill?', peak, bowl.ball + 3], ['Luck', cy - 4, 74]].map(([text, y, from], i) => {
      const o = new T.Group(), art = sign(300, 120, (g2, w, h) => { g2.fillStyle = i ? colours.ink : '#b83f00'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.font = '600 78px Outfit, sans-serif'; g2.fillText(text, w / 2, h * 0.54) }); art.paint(); o.position.set(0, y, 0)
      const line = mesh(new T.CylinderGeometry(1.1, 1.1, 1, 8).rotateZ(Math.PI / 2).translate(0.5, 0, 0), paint.brass, o, from, 0, r * 0.2); line.scale.x = 116 - from; mesh(new T.RoundedBoxGeometry(66, 27, 6, 4, 2.9), paint.cream, o, 148, 0, r * 0.2)
      const words = new T.Mesh(new T.PlaneGeometry(62, 24.8), new T.MeshBasicMaterial({ map: art.texture, transparent: true, toneMapped: false })); words.position.set(148, 0, r * 0.2 + 3.4); o.add(words); o.traverse(m => { m.castShadow = false }); s.add(o); return o
    }); let shownTags = seen
    const lay = lift => { for (let i = 0; i < lies.length; i++) { const [x, y, z] = lies[i], hop = lift ? Math.max(0, Math.sin(lift * Math.PI * 1.6 - (y - cy + r) * 0.012 + i)) * lift * 12 : 0; pearls.setMatrixAt(i, matrix.compose(at.set(x, y + hop, z), turn.identity(), size.setScalar(q))) } pearls.instanceMatrix.needsUpdate = true }; lay(0)
    let shown = -1, jolt = 0
    pearls.computeBoundingSphere(); pearls.boundingSphere.radius += 12; lamps.computeBoundingSphere()
    return { bounce() { jolt = 1 }, keep() { for (const c of coins) kept.set(c.button, { t: c.t, in: c.in, turn: c.turn }) }, update(dt, time, near) {
      shownTags = spring(...shownTags, arrived && cheer < 2.3 ? 1 : 0, dt, 120, 13); tags.forEach((o, i) => { const q2 = Math.max(0.0001, shownTags[0]); o.visible = q2 > 0.02; o.scale.set(q2, Math.min(1, q2), 1) })
      if (jolt) { jolt = Math.max(0, jolt - dt / 0.8); lay(jolt) }
      // Lamps fill up as the marble comes round, then run around when it has landed.
      const part = clamp((u - way.along[spiral.from]) / (way.along[spiral.to] - way.along[spiral.from])), step = cheer > 0 ? Math.floor(time * 9) + 100 : Math.round(part * 30)
      if (step !== shown) { shown = step; for (let i = 0; i < 30; i++) { const on = cheer > 0 ? (i + step) % 3 : i < part * 30; lamps.setColorAt(i, tint.set(on ? '#fff3cf' : dark ? '#7b5a35' : '#caa673')); glows.setColorAt(i, tint.set(on ? dark ? '#ffc98a' : '#c98f4a' : '#000')) } lamps.instanceColor.needsUpdate = glows.instanceColor.needsUpdate = true }
      coins.forEach((coin, i) => {
        const goal = arrived ? 1 : 0; coin.t = goal > coin.t ? Math.min(1, coin.t + dt / 0.95 * (cheer < 3.2 - i * 0.09 || coin.t ? 1 : 0)) : Math.max(0, coin.t - dt / 0.5)
        const t = coin.t, { o, under, d } = coin; o.visible = under.visible = t > 0.02
        // Chosen: it stands up and faces you. Not chosen: it leans back and is smaller.
        const yes = coin.button.getAttribute('aria-pressed') === 'true' ? 1 : 0, hot = coin.button.matches(':hover,:focus-visible') ? 1 : 0; coin.in = spring(...coin.in, yes, dt, 190, 13); coin.turn = spring(...coin.turn, hot * 0.5, dt, 90, 9)
        const land = Math.min(1, t / 0.78), after = clamp((t - 0.78) / 0.22), big = coin.in[0]
        o.position.set(mix(c.x, coin.x, land), -mix(c.floor - 230 * k, coin.y, land * land) + 4 * land * (1 - land) * 130 + Math.sin(after * Math.PI) * 9, mix(0, 30, land)); o.scale.setScalar(d * 1.62 * mix(0.76, 1, big) * smooth(t / 0.12)); o.rotation.set(mix(0.72, 1.32, big) - (1 - land) * 13, 0, coin.turn[0] - 0.12 * big, 'YXZ')
        under.position.set(coin.x + 3, -coin.y - d * 0.5, 0); under.scale.setScalar(Math.max(0.001, d * 0.95 * land * smooth(t * 2) * mix(0.55, 1, big)))
      })
    } }
  }

  /** Measures the page and builds everything again. */
  function build() {
    stale = false
    const b = sections.map(box), cup = box(cupBox); W = document.documentElement.clientWidth; narrow = innerWidth < 901
    const lane = Math.min(110, Math.max(W * 0.05, 16)), next = [W, ...b.flatMap(x => [Math.round(x.top), Math.round(x.bottom)]), Math.round(cup.height), Math.round(cup.left), Math.round(box(picks[0]).top)].join()
    const reach = () => { plan = schedule(way, innerHeight, Math.min(document.documentElement.scrollHeight - innerHeight, Math.max(1, cup.bottom - innerHeight * 0.8))) }
    if (next === key) return reach(); key = next // the bars of a phone's browser come and go: only the timing changes
    const old = way && { way, u }; stage?.keep()
    R = narrow ? clamp(lane * 0.35, 5.6, 9) : lane * 0.176; wall = R * 4.8
    const gaps = plans.map((p, i) => [box(sections[i + 1].previousElementSibling).bottom, b[i + 1].top]), unit = Math.min(cup.height / 478, cup.width / 372), under = box(document.getElementById('stage')).bottom - R * 1.2 - 10
    const last = { x: cup.left + cup.width / 2, floor: cup.bottom - 62 * unit, u: unit }
    way = course({ width: W, R, left: lane * 0.46, right: W - lane * 0.46, narrow, tray: trayAt(), under, gaps, cup: last, plans })
    reach()
    // Off with the old one.
    root.traverse(o => { if (o.isMesh && !Object.values(shape).includes(o.geometry) && !o.userData.keep) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); if (o.material && !fixed.has(o.material)) o.material.dispose() }); root.clear(); toys = []; moving = []

    const from = gaps[0][0], low = gaps.at(-1)[1] + 130, back = new T.Mesh(new T.PlaneGeometry(W + 200, low - from), shade); skyEnds.value.set(-low, -low + 150); back.position.set(W / 2, -(low + from) / 2, -wall); back.receiveShadow = true; root.add(back)
    const floor = new T.Mesh(new T.PlaneGeometry(W + 400, 900).rotateX(-Math.PI / 2), floorShade); floor.position.set(W / 2, -last.floor, 0); floor.receiveShadow = true; root.add(floor)

    const { pts, along: lengths, parts, marks } = way, mounts = []
    for (let a = 0; a < pts.length;) {
      let e = a; while (e + 1 < pts.length && pts[e + 1][3] === pts[a][3]) e++
      if (pts[a][3] === RAIL && e - a > 3) for (let i = a; i < e; i += 170) { const m = new T.Mesh(rails(i, Math.min(e, i + 170 + (e - i - 170 < 12 ? 12 : 0))), paint.brass); m.castShadow = m.receiveShadow = true; root.add(m) }
      a = e + 1
    }
    const busy = i => marks.some(m => Math.abs(lengths[m.i] - lengths[i]) < R * 7), spiral = parts.find(p => p.type === 'spiral')
    for (let i = 4, d = 0; i < spiral.from; i++) if (pts[i][3] === RAIL && Math.abs(way.way[i * 3]) > 0.985 && pts[i][1] < gaps.at(-1)[1] && lengths[i] > d && !busy(i)) { mounts.push([pts[i][0], pts[i][1] + R * under2, pts[i][2] - R * 0.2]); d = lengths[i] + R * 17 }
    const bars = parts.filter(p => p.type === 'bar'), poles = parts.filter(p => p.type === 'pole'), tubes = parts.filter(p => p.type === 'tube'), collars = []
    for (const p of poles) for (let y = p.from + R * 2, n = Math.max(1, Math.round((p.to - p.from) / (R * 26))), i = 0; i <= n; i++) mounts.push([p.x, mix(p.from + R * 1.2, p.to - R * 1.2, i / n), p.z])
    for (const p of tubes) for (let n = Math.max(1, Math.round((p.to - p.from) / (R * 13))), i = 0; i <= n; i++) { const y = mix(p.from, p.to, i / n); collars.push([p.x, y, 0]); mounts.push([p.x, y, -R * 1.3]) }
    for (const p of bars) mounts.push([p.x, p.y + R * 1.3, -R * 0.9])
    many(shape.mount, paint.pale, mounts, root, ([x, y]) => { at.set(x, -y, -wall); turn.identity(); size.setScalar(R * 0.8) }, true)
    many(shape.stem, paint.brass, mounts, root, ([x, y, z]) => { at.set(x, -y, -wall); turn.identity(); size.set(R, R, z + wall) }, true)
    many(shape.pole, paint.chrome, poles, root, p => { at.set(p.x, -(p.from + p.to) / 2, p.z); turn.identity(); size.set(R * 1.15, p.to - p.from, R * 1.15) }, true)
    many(shape.knob, paint.orange, poles.flatMap(p => [[p.x, p.from, p.z], [p.x, p.to, p.z]]), root, ([x, y, z]) => { at.set(x, -y, z); turn.identity(); size.setScalar(R) }, true)
    many(shape.collar, paint.brass, collars, root, ([x, y, z]) => { at.set(x, -y, z); turn.identity(); size.setScalar(R) }, true)
    for (const p of tubes) { const m = new T.Mesh(shape.tube, glass); m.position.set(p.x, -(p.from + p.to) / 2, 0); m.scale.set(R, p.to - p.from, R); m.renderOrder = 4; m.castShadow = true; root.add(m) }
    if (bars.length) {
      const put = (p, dip) => { turn.setFromAxisAngle(zAxis, -p.turn); at.set(p.x, -p.y - R * (1.27 + dip * 0.5), 0); size.setScalar(R); return matrix.compose(at, turn, size) }
      const m = many(shape.bar, paint.bars, bars, root, p => { put(p, 0) }); bars.forEach((p, i) => { m.setColorAt(i, tint.set(four[p.n % 4])); p.d = lengths[p.i]; p.dip = 0 })
      let before = null
      moving.push({ update(dt) {
        let any = false
        for (let i = 0; i < bars.length; i++) { const p = bars[i]; if (before !== null && (before < p.d) !== (u < p.d)) { p.dip = 1; sound('bar', { n: p.n, pan: p.x / W * 1.6 - 0.8 }) } if (p.dip > 0) { p.dip = Math.max(0, p.dip - dt / 0.28); m.setMatrixAt(i, put(p, Math.sin(p.dip * Math.PI) * (p.dip))); any = true } }
        before = u; if (any) m.instanceMatrix.needsUpdate = true
      } })
    }
    for (const m of marks) if (m.toy && makers[m.toy]) {
      const g = new T.Group(); g.position.set(m.x, -m.y, m.z ?? 0); g.scale.setScalar(R); root.add(g); m.d = lengths[m.i]; if (m.toy === 'seesaw') m.mid = (lengths[m.from] + lengths[m.to]) / 2
      toys.push({ m, was: null, ...makers[m.toy](g, m) })
    }
    last.ball = bowl.ball * unit; stage = finale(last); way.stage = last; tubeUp(last, lane, b)
    way.drop = lengths[spiral.to]; way.signs = plans.map((p, i) => ({ id: p.id, d: lengths[marks.find(m => m.id === p.id).i], lit: false }))
    if (old && u !== null) { let i = 0; while (i < old.way.stops.length - 2 && old.way.along[old.way.stops[i + 1][0]] < u) i++; const f = w => [w.along[w.stops[i][0]], w.along[w.stops[i + 1][0]]], [a0, a1] = f(old.way), [b0, b1] = f(way); u = clamp(mix(b0, b1, (u - a0) / (a1 - a0 || 1)), 0, way.total) }
  }
  const under2 = under + 0.1
  const along = (_, d) => d

  // ---- the way back up: a glass tube at the left edge
  let up = null
  function tubeUp(c, lane, b) {
    const k = c.u, x = lane * 0.46, z = R * 2.2, hx = c.x, hy = c.floor - 366 * k, bend = Math.max(R * 3, Math.min(60, (hx - x) * 0.3)), across = Math.min(hy - bend - R * 1.5, narrow ? 1e9 : box(title).top - R * 3), top = Math.min(b.at(-1).top - (b.at(-1).top - b.at(-2).bottom) * 0.12, across - bend - R * 3)
    const points = [[hx, hy], [hx, across + bend]]; for (let i = 1; i <= 8; i++) { const a = i / 8 * Math.PI / 2; points.push([hx - bend + Math.cos(a) * bend, across + bend - Math.sin(a) * bend]) } points.push([mix(hx - bend, x + bend, 0.5), across], [x + bend, across]); for (let i = 1; i <= 8; i++) { const a = i / 8 * Math.PI / 2; points.push([x + bend - Math.sin(a) * bend, across - bend + Math.cos(a) * bend]) } points.push([x, mix(across - bend, top, 0.5)], [x, top])
    const curve = new T.CatmullRomCurve3(points.map(([a, y]) => new T.Vector3(a, -y, 0)), false, 'centripetal'), g = new T.Group(); root.add(g)
    const m = new T.Mesh(new T.TubeGeometry(curve, 150, R * 1.24, 24), glass); m.renderOrder = 4; m.castShadow = true; g.add(m)
    const horn = mesh(turned([[1.24, 0], [1.3, 0.5], [1.6, 1.3], [2.3, 2.1], [2.75, 2.35], [2.8, 2.5], [2.62, 2.5], [2.1, 2.2], [1.45, 1.4], [1.16, 0.5], [1.14, 0]], 36).rotateZ(Math.PI), paint.brass, g, hx, -hy, 0); horn.scale.setScalar(R * 1.25); horn.material.side = T.DoubleSide
    const ring = (px, py, flat) => { const o = mesh(shape.collar, paint.brass, g, px, -py, 0); o.scale.setScalar(R); if (flat) o.rotation.z = Math.PI / 2 }
    ring(hx, hy - R * 0.4); ring(hx, across + bend); ring(hx - bend, across, true); ring(x + bend, across, true); ring(x, across - bend); ring(x, top)
    for (let i = 1, n = Math.floor((hx - x - 2 * bend) / (R * 22)); i <= n; i++) ring(mix(hx - bend, x + bend, i / (n + 1)), across, true)
    // The long part only exists while the marble flies through it.
    const long = new T.Group(); long.visible = false; g.add(long); const pipe = new T.Mesh(shape.tube, glass); pipe.renderOrder = 4; pipe.frustumCulled = false; pipe.position.set(x, 0, z); long.add(pipe)
    const every = R * 15, spots = []; for (let y = top - every; y > -every; y -= every) spots.push(y)
    const rings = many(shape.collar, paint.brass, spots, long, y => { at.set(x, -y, z); turn.identity(); size.setScalar(R) }), length = curve.getLength()
    up = { curve, length, x, z, top, horn: [hx, hy + R * 1.2], total: length + top + 60, long, pipe, show(y) {
      long.visible = y !== null; if (y === null) return
      const a = Math.max(-80, y - innerHeight * 1.1), e = Math.min(top, y + innerHeight * 0.75); pipe.scale.set(R, Math.max(1, e - a), R); pipe.position.y = -(a + e) / 2
      spots.forEach((s, i) => rings.setMatrixAt(i, matrix.compose(at.set(x, -s, z), turn.identity(), size.setScalar(R * backOut(clamp(Math.min((s - a) / 140, (e - s) / 140)))) ))); rings.instanceMatrix.needsUpdate = true
    } }
  }
  /** Where the marble is, d pixels into the glass tube. */
  const inTube = d => { if (d < up.length) { up.curve.getPointAt(clamp(d / up.length), at); at.z = up.z * smooth((d / up.length - 0.7) / 0.3); return at } return at.set(up.x, -(up.top - (d - up.length)), up.z) }

  function place(d) {
    const { along: l, pts } = way; let a = 0, b = l.length - 1; while (b - a > 1) { const m = a + b >> 1; l[m] <= d ? a = m : b = m }
    const f = clamp((d - l[a]) / (l[b] - l[a] || 1)), j = (f > 0.5 ? b : a) * 3; axis.set(way.side[j], way.side[j + 1], way.side[j + 2])
    return at.set(mix(pts[a][0], pts[b][0], f), -mix(pts[a][1], pts[b][1], f), mix(pts[a][2], pts[b][2], f))
  }
  const live = (p) => { const [x, y] = world.screen('machine', ...p); return [x, y + scrollY] }

  // ---- the trip back to the top
  const stop = () => { if (!lift) return; const p = marble.position.clone(); up.show(null); lift = null; u = plan(scrollY); v = 0; slip.copy(p).sub(place(u)); marble.visible = true }
  for (const name of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(name, event => { if (lift && !(name === 'keydown' && ['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(event.key))) stop() }, { passive: true })
  function rise(real, height) {
    const L = lift; L.t += real
    if (L.phase === 'hop') {
      const t = Math.min(1, L.t / 0.5), [hx, hy] = up.horn; marble.position.set(mix(L.from.x, hx, smooth(t)), mix(L.from.y, -hy, t * t * t), mix(L.from.z, 0, t)); marble.scale.setScalar(mix(way.stage.ball, R, smooth(t)))
      if (t === 1) { L.phase = 'fly'; L.t = 0; L.long = clamp(up.total / 3400, 1.5, 2.6); L.scroll = scrollY; sound('launch') }
    } else if (L.phase === 'fly') {
      const t = Math.min(1, L.t / L.long), a = t ** 2.3, f = a / (a + (1 - t) ** 1.7), p = inTube(f * up.total), y = -p.y; marble.position.copy(p); up.show(y)
      L.start ??= y - height * 0.55; const goal = Math.max(0, y - height * 0.55 + (L.scroll - L.start) * (1 - smooth(f * 5))); scrollTo({ top: Math.min(L.scroll, goal), behavior: 'instant' })
      if (t === 1) { L.phase = 'dive'; L.t = 0; L.from.copy(marble.position); scrollTo({ top: 0, behavior: 'instant' }) }
    } else if (L.phase === 'dive') { // over the page and into the globe
      const t = Math.min(1, L.t / 0.7), [gx, gy] = live([0, 6.95, 0.14]); marble.position.set(mix(L.from.x, gx, t), mix(L.from.y, -gy, t * t) + 4 * t * (1 - t) * 30, mix(up.z, 0, t)); marble.scale.setScalar(R * (1 - smooth((t - 0.86) / 0.14)))
      up.show(t < 0.5 ? -60 - t * innerHeight : null)
      if (t === 1) { L.phase = 'wait'; L.t = 0; sound('coin', { into: true }); up.show(null) }
    } else if (L.phase === 'wait') { marble.scale.setScalar(0.001); if (L.t > 0.55) { L.phase = 'out'; L.t = 0; sound('clack') } } else { // out of the tray
      const t = Math.min(1, L.t / 0.45), [x, y] = live(rest); marble.position.set(mix(x - R * 5, x, smooth(t)), -y + Math.abs(Math.cos(t * Math.PI * 1.5)) * (1 - t) * R * 1.2, 0); marble.scale.setScalar(R * smooth(t * 5))
      if (t === 1) { lift = null; u = 0; v = 0; on.home() }
    }
    turn.setFromAxisAngle(xAxis, real * 14); marble.quaternion.premultiply(turn)
  }

  const layer = {
    scene, camera, ready: false,
    up() { if (!lift && way) { lift = { phase: 'hop', t: 0, from: marble.position.clone() }; arrived = false; on.landed?.(false); world.wake(600) } },
    night(yes) {
      dark = yes; sun.color.set(yes ? '#a9cbff' : '#ffe9cc'); sun.intensity = yes ? 0.9 : 3.6; fill.intensity = 0.1; rim.color.set(yes ? '#8fc4ff' : '#dff1ff'); rim.intensity = yes ? 2 : 2.6 // as light() in world.js
      for (const [m, day, late] of [[shade, 0.24, 0.42], [floorShade, 0.34, 0.55]]) { m.color.set(yes ? '#020a14' : '#0b3f66'); m.opacity = yes ? late : day }
    },
    /** For the checks. */
    get state() { return { u, total: way?.total, goal: plan?.(scrollY), x: marble.position.x, y: -marble.position.y - scrollY, R, lift: lift?.phase ?? null, arrived } },
    update(dt, time, { still, width, height, real = dt }) {
      if (still) return false
      if (H !== height) { H = height; stale = true }
      if (stale || (checked += dt) > 1.5) { checked = 0; stale = true; build() }
      const s = scrollY
      // Camera: straight ahead, so that the page's plane keeps its pixels, but from a higher place.
      const D = height * far, near = D * 0.45, q = near / D, cy = -(s + height / 2) + D * above
      camera.position.set(width / 2, cy, D); camera.projectionMatrix.makePerspective(-width / 2 * q, width / 2 * q, (height / 2 - D * above) * q, (-height / 2 - D * above) * q, near, D * 1.6); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
      const mid = -(s + height / 2), reach = Math.hypot(width, height) / 2 + 60
      sun.target.position.set(width / 2, mid, 0); sun.position.set(width / 2 - 0.42 * 900, mid + 0.8 * 900, 900); rim.target.position.copy(sun.target.position); rim.position.set(width / 2 + 700, mid + 300, -500)
      if (sun.userData.reach !== reach) { sun.userData.reach = reach; Object.assign(sun.shadow.camera, { left: -width / 2 - 60, right: width / 2 + 60, top: reach, bottom: -reach, near: 200, far: 2400 }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.mapSize.setScalar(narrow ? 1024 : 2048); sun.shadow.normalBias = 0.6 }

      const goal = plan(s), before = u ?? goal
      if (u === null) u = goal
      if (lift) { u = way.total; rise(Math.min(real, 0.2), height) } else {
        [u, v] = spring(u, v, goal, dt, 38, 10.4); if (u < 0) { u = 0; v = 0 } if (u > way.total) { u = way.total; v *= -0.3 }
        const p = place(u); slip.multiplyScalar(Math.exp(-6 * dt)); marble.position.copy(p).add(slip); marble.scale.setScalar(mix(R, way.stage.ball, smooth((u - way.drop) / (way.total - way.drop)))) // it grows on its way into the bowl, as if it came closer
        if (u < R * 30 && s < height) { const [x, y] = live(rest), k = 1 - smooth(u / (R * 14)); marble.position.x += (x - way.pts[0][0]) * k; marble.position.y -= (y - way.pts[0][1]) * k }
        turn.setFromAxisAngle(axis, -(u - before) / (R * under)); marble.quaternion.premultiply(turn)
      }
      for (const t of toys) {
        const near = u - t.m.d; if (t.hit && t.was !== null && !lift && (t.was < 0) !== (near < 0)) t.hit(v * t.m.dir || 0); t.was = near; t.update(dt, near)
      }
      for (const m of moving) m.update(dt)
      for (const g of way.signs) if (!g.lit && u >= g.d) { g.lit = true; on.passed(g.id) }
      const home = !lift && u > way.total - R * 1.5
      if (home && !arrived && layer.ready && Math.abs(v) < 4000) { arrived = true; on.landed?.(true); cheer = 3.2; stage.bounce(); sound('cup') } else if (arrived && !home && u < way.total - R * 14) { arrived = false; on.landed?.(false) }
      cheer = Math.max(0, cheer - dt); stage.update(dt, time)
      return true
    }
  }
  return layer
}
