// The field of 30: a glass tank of water. The water level is the market, each post is one strategy, and the top of a post is its real lead.
import { T, clamp, colours, ease, enamel, metal, mix, random, shadows, sign, smooth, spring } from './kit.js'

const unit = 0.72                 // height of one point a year
const pitch = 0.8, body = 0.235, ring = 0.33, ringTall = 0.2, buoyTall = 0.2
const floor = 0.6                 // top of the tray inside the tank
const letters = ['r', 'c', 'p', 'q']
const day = { water: '#1f9fd8', deep: '#0a62a6', sheen: '#f2fbff', behind: '#26405f', clear: 0.05, thick: 0.2 }
const night = { water: '#1c6ea6', deep: '#0a3a61', sheen: '#8fc4ea', behind: '#14304f', clear: 0.08, thick: 0.28 }

// ---- shapes with rounded corners, all made by sweeping a profile along a rounded rectangle
function outline(w, d, r) {
  const out = [], corner = 9, run = (x0, z0, x1, z1, nx, nz) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.4)); for (let i = 1; i < n; i++) out.push([mix(x0, x1, i / n), mix(z0, z1, i / n), nx, nz]) }
  const x = w / 2 - r, z = d / 2 - r
  for (const [cx, cz, from] of [[x, z, 0], [-x, z, 1], [-x, -z, 2], [x, -z, 3]]) {
    for (let i = 0; i <= corner; i++) { const a = (from + i / corner) * Math.PI / 2; out.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r, Math.cos(a), Math.sin(a)]) }
    if (from === 0) run(x, d / 2, -x, d / 2, 0, 1); if (from === 1) run(-w / 2, z, -w / 2, -z, -1, 0)
    if (from === 2) run(-x, -d / 2, x, -d / 2, 0, -1); if (from === 3) run(w / 2, -z, w / 2, z, 1, 0)
  }
  return out
}
function build(position, normal, index) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(position), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(normal), 3)); g.setIndex(index)
  return g
}
/** profile: [offset outwards, y][] from bottom to top. cap fills the top. */
function sweep(loop, profile, { cap = false, closed = false } = {}) {
  const n = loop.length, m = profile.length, p = [], q = [], index = []
  profile.forEach(([o, y], k) => {
    const a = profile[closed ? (k + m - 1) % m : Math.max(0, k - 1)], b = profile[closed ? (k + 1) % m : Math.min(m - 1, k + 1)]
    let up = -(b[0] - a[0]), side = b[1] - a[1]; const long = Math.hypot(up, side) || 1; up /= long; side /= long
    for (const [x, z, nx, nz] of loop) { p.push(x + nx * o, y, z + nz * o); q.push(nx * side, up, nz * side) }
  })
  for (let k = 0; k < (closed ? m : m - 1); k++) for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + (i + 1) % n, c = (k + 1) % m * n + i, d = (k + 1) % m * n + (i + 1) % n; index.push(a, c, b, b, c, d) }
  if (cap) {
    const start = p.length / 3, [o, y] = profile[m - 1]
    for (const [x, z, nx, nz] of loop) { p.push(x + nx * o, y, z + nz * o); q.push(0, 1, 0) }
    p.push(0, y, 0); q.push(0, 1, 0)
    for (let i = 0; i < n; i++) index.push(start + i, start + n, start + (i + 1) % n)
  }
  return build(p, q, index)
}
const slab = (o, y0, y1, r, n = 6) => {
  const out = [[o - r - 0.05, y0]]
  for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + i / n * Math.PI / 2; out.push([o - r + Math.cos(a) * r, y0 + r + Math.sin(a) * r]) }
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI / 2; out.push([o - r + Math.cos(a) * r, y1 - r + Math.sin(a) * r]) }
  out.push([o - r - 0.05, y1])
  return out
}
const bead = (o, y, r, n = 10) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return [o + Math.cos(a) * r, y + Math.sin(a) * r] })
const lathe = (points, around) => new T.LatheGeometry(points.map(([x, y]) => new T.Vector2(x, y)), around)
/** Colours the corners of a geometry, to darken the seams between the rings. */
function shade(g, tone) {
  const p = g.attributes.position, c = new Float32Array(p.count * 3)
  for (let i = 0; i < p.count; i++) { const t = tone(p.getX(i), p.getY(i), p.getZ(i)); Array.isArray(t) ? c.set(t, i * 3) : c.fill(t, i * 3, i * 3 + 3) }
  g.setAttribute('color', new T.BufferAttribute(c, 3)); return g
}

// ---- water, shared by the surface, the sides and everything that stands in it
const waves = `uniform float time,slosh,level;
float wave(vec2 p){return slosh*(.5*sin(p.x*.85-time*2.7)+.32*sin(p.x*1.6+p.y*1.2+time*3.4)+.18*sin(p.x*3.1-p.y*2.-time*4.3))+.011*sin(p.x*1.5+time*1.1)+.009*sin(p.x*2.7-p.y*2.2-time*1.5);}`
const light = `float caustic(vec2 q){float t=time*.5+23.;vec2 p=q-250.,i=p;float c=1.;for(int n=0;n<4;n++){float s=t*(1.-3.5/float(n+1));i=p+vec2(cos(s-i.x)+sin(s+i.y),sin(s-i.y)+cos(s+i.x));c+=1./length(vec2(p.x*.005/sin(i.x+s),p.y*.005/cos(i.y+s)));}return clamp(pow(abs(1.17-pow(c*.25,1.4)),8.),0.,1.);}`

export function tank(results, on) {
  const group = new T.Group(), stage = on.stage
  const every = results.strategies.flatMap(x => Object.values(x.costs).map(c => c.lead))
  const depth = Math.max(1.6, -Math.min(...every) * unit + ringTall + buoyTall + 0.34), high = Math.max(0.9, Math.max(...every) * unit), level = floor + depth
  const shared = { time: { value: 0 }, slosh: { value: 0 }, level: { value: level }, deep: { value: new T.Color() }, water: { value: new T.Color() }, sheen: { value: new T.Color() }, clear: { value: 0.3 }, thick: { value: 0.5 } }
  /** Tints a material below the water line and lets light dance on it. */
  const wet = material => {
    material.onBeforeCompile = s => {
      Object.assign(s.uniforms, shared)
      for (const k of ['vertex', 'fragment']) s[k + 'Shader'] = s[k + 'Shader'].replace(`#include <normal_pars_${k}>`, 'centroid varying vec3 vNormal;').replace('varying vec3 vViewPosition;', 'centroid varying vec3 vViewPosition;')
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 at;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 spot=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nspot=instanceMatrix*spot;\n#endif\nat=(modelMatrix*spot).xyz;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 at;uniform vec3 deep;${waves}${light}`)
        // Without this the clear coat draws a dark hairline round every post.
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat*=smoothstep(.02,.3,abs(dot(normal,normalize(vViewPosition))));\n#endif')
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>
float under=level+wave(at.xz)-at.y;
if(under>0.){float far=1.-exp(-under*.42);gl_FragColor.rgb=mix(gl_FragColor.rgb*exp(-under*vec3(.15,.05,.015))*vec3(.92,.98,1.),deep,far*.16);
gl_FragColor.rgb+=vec3(.75,.95,1.)*caustic(at.xz*2.3+at.y*vec2(.9,.6))*.5*(1.-far*.8)*smoothstep(0.,.2,under);}
else gl_FragColor.rgb*=1.-.18*smoothstep(-.09,0.,under);`)
    }
    return material
  }

  // ---- the posts
  const count = results.strategies.length, dummy = new T.Object3D(), tint = new T.Color(), glow = new T.Color('#4d9be0')
  const paint = { won: new T.Color(colours.orange), unproven: new T.Color(colours.orange), luck: new T.Color(colours.cream), behind: new T.Color() }
  const posts = results.strategies.map((s, i) => ({ s, i, id: s.id, exit: s.exit, own: letters.filter(l => s.id.split('-')[0].includes(l)), x: 0, z: 0, y: [level, 0], goal: level, wait: 0, tone: new T.Color(), fat: 1, hop: 9 }))
  const byId = new Map(posts.map(p => [p.id, p]))
  const many = (geometry, material, n) => { const mesh = new T.InstancedMesh(geometry, material, n); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); group.add(mesh); return mesh }

  const coat = { roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 }
  const stem = many(new T.CylinderGeometry(body, body, 1, 24, 1, true).translate(0, -0.5, 0), wet(new T.MeshPhysicalMaterial(coat)), count)
  const foot = many(lathe([[0.36, 0], [0.36, 0.035], [0.345, 0.06], [0.3, 0.078], [0.262, 0.11], [0.235, 0.17]], 24), wet(new T.MeshPhysicalMaterial(coat)), count)
  const collar = many(lathe(Array.from({ length: 9 }, (_, i) => { const a = -Math.PI / 2 + i / 8 * Math.PI; return [0.236 + Math.cos(a) * 0.036, Math.sin(a) * 0.03] }), 24), wet(metal(colours.brass, { roughness: 0.24 })), count)
  const puck = lathe([[0.2, 0], [0.285, 0.004], [0.315, 0.022], [0.329, 0.055], [0.33, 0.1], [0.324, 0.14], [0.302, 0.17], [0.262, 0.186], [0.18, 0.195], [0.08, 0.199], [0, ringTall]], 26)
  shade(puck, (x, y) => { const r = Math.hypot(x, 0); return mix(0.5, 1, smooth(y / 0.055)) })
  const rings = many(puck, wet(new T.MeshPhysicalMaterial({ ...coat, vertexColors: true })), posts.reduce((n, p) => n + p.own.length, 0))
  const lifebuoy = shade(new T.TorusGeometry(0.3, 0.083, 10, 32).rotateX(Math.PI / 2), (x, y, z) => { const a = ((Math.atan2(z, x) / Math.PI * 180 + 405) % 90); return a < 34 ? [1, 0.145, 0.006] : [0.98, 0.965, 0.92] })
  const buoys = many(lifebuoy, wet(new T.MeshPhysicalMaterial({ ...coat, vertexColors: true })), posts.filter(p => p.exit).length)
  let n = 0; for (const p of posts) { p.ring = n; for (const l of p.own) rings.setColorAt(n++, tint.set(colours[l])) }

  // Pointing: one invisible box round each post.
  const hits = many(new T.BoxGeometry(pitch * 0.98, 1, pitch * 0.98).translate(0, -0.5, 0), new T.MeshBasicMaterial({ visible: false }), count)
  hits.castShadow = hits.receiveShadow = false; hits.userData.action = { post: true }

  // The flag of the machine stands on your own strategy.
  const flag = new T.Group(), cloth = new T.PlaneGeometry(0.62, 0.36, 14, 2).translate(0.31, 0, 0), flat = cloth.attributes.position.array.slice()
  const pole = new T.Mesh(new T.CylinderGeometry(0.022, 0.026, 0.74, 12).translate(0, 0.37, 0), metal(colours.brass)), knob = new T.Mesh(new T.SphereGeometry(0.05, 16, 12).translate(0, 0.76, 0), metal(colours.brass))
  const sail = new T.Mesh(cloth, enamel(colours.orange, { side: T.DoubleSide, roughness: 0.5, clearcoat: 0.3 })); sail.position.y = 0.53
  flag.add(shadows(pole), shadows(knob), shadows(sail, true, false)); group.add(flag)

  // Drops thrown up when a post breaks the surface.
  const drops = Array.from({ length: 150 }, () => ({ t: 9 })), spray = many(new T.SphereGeometry(1, 10, 8), new T.MeshPhysicalMaterial({ color: '#d9f3ff', roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.85 }), drops.length)
  spray.castShadow = spray.receiveShadow = false
  const rand = random(5); let nextDrop = 0
  const ripple = Array.from({ length: count }, () => new T.Vector4(0, 0, 9, 0))
  function splash(p, speed) {
    const power = clamp(Math.abs(speed) / 4, 0.25, 1); ripple[p.i].set(p.x, p.z, 0, power); shake = Math.min(0.13, shake + 0.018 * power)
    for (let i = 0, k = Math.round(9 * power); i < k; i++) {
      const a = (i + rand() * 0.8) / k * Math.PI * 2, out = 0.4 + rand() * 0.75
      Object.assign(drops[nextDrop++ % drops.length], { t: 0, x: p.x + Math.cos(a) * 0.34, z: p.z + Math.sin(a) * 0.34, vx: Math.cos(a) * out, vz: Math.sin(a) * out, vy: (1.9 + rand() * 1.9) * (0.5 + power * 0.5), size: 0.022 + rand() * 0.035 })
    }
  }

  // ---- the tank itself; built again when the shape of the stage changes
  const surface = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide,
    uniforms: { ...shared, ripple: { value: ripple }, stand: { value: Array.from({ length: count }, () => new T.Vector3()) } },
    vertexShader: `varying vec3 at;${waves}void main(){vec3 p=position;p.y+=wave(p.xz);at=p;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying vec3 at;uniform vec3 deep,water,sheen;uniform vec4 ripple[${count}];uniform vec3 stand[${count}];${waves}${light}
void main(){vec2 p=at.xz;vec2 slope=vec2(0.);float foam=0.;
for(int i=0;i<${count};i++){vec4 r=ripple[i];if(r.z<2.6){vec2 d=p-r.xy;float l=length(d)+.001,x=l-.3-r.z*1.15;slope+=d/l*cos(x*17.)*exp(-x*x*9.)*exp(-r.z*1.5)*r.w*.55;foam+=exp(-x*x*90.)*exp(-r.z*2.6)*r.w*.5;}
vec3 s=stand[i];vec2 e=p-s.xy;float l=length(e);if(s.z>0.&&l<1.){float x=l-s.z;slope+=e/(l+.001)*cos(x*24.-time*3.)*exp(-max(x,0.)*7.)*.09;foam+=(1.-smoothstep(.0,.05,x))*smoothstep(-.07,-.03,x)*.75;}}
float h=.03;slope+=vec2(wave(p+vec2(h,0.))-wave(p-vec2(h,0.)),wave(p+vec2(0.,h))-wave(p-vec2(0.,h)))/(2.*h)*1.3;
slope+=.035*vec2(sin(p.x*5.+p.y*3.+time*1.3)+sin(p.x*9.-p.y*6.-time*1.9),cos(p.y*6.-p.x*2.+time*1.6));
vec3 n=normalize(vec3(-slope.x,1.,-slope.y)),v=normalize(cameraPosition-at),r=reflect(-v,n);
float f=.04+.96*pow(1.-clamp(dot(v,n),0.,1.),4.);
vec3 sky=mix(sheen*.93,sheen,smoothstep(.0,.6,r.y));sky=mix(sky,water*1.25,.3);
float key=smoothstep(.94,.985,dot(r,normalize(vec3(-.55,.62,.56))))+smoothstep(.955,.99,dot(r,normalize(vec3(.1,.8,-.45))))*.7;
vec3 c=mix(mix(water,deep,.12),sky,clamp(f*1.25,0.,1.));float a=mix(clear+.16,.94,f);
c+=vec3(.8,.95,1.)*caustic(p*1.9)*.12;
c=mix(c,vec3(1.),clamp(foam,0.,1.)*.85);c+=key*.9;a=clamp(a+foam*.7+key*.8,0.,1.);
gl_FragColor=vec4(c,a);
#include <colorspace_fragment>
}`.replace('uniform vec3 deep,water,sheen;', 'uniform vec3 deep,water,sheen;uniform float clear;')
  })
  const side = new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: shared,
    vertexShader: `varying vec3 at;varying vec3 n;varying float up;${waves}void main(){vec3 p=position;up=step(.5,normal.y);if(up>.5)p.y=level+wave(p.xz);at=p;n=vec3(normal.x,0.,normal.z);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying vec3 at;varying vec3 n;uniform vec3 deep,water,sheen;uniform float clear,thick;${waves}
void main(){float d=level+wave(at.xz)-at.y,k=1.-exp(-d*.5);vec3 v=normalize(cameraPosition-at);float edge=pow(1.-abs(dot(normalize(n),v)),3.);
vec3 c=mix(water,deep,k*.85);float a=mix(clear,thick,k)+edge*.25;float line=1.-smoothstep(.028,.05,d);c=mix(c,vec3(1.),line*.95);a=mix(a,1.,line*.95);c+=sheen*.1*(1.-smoothstep(.0,.3,d));
gl_FragColor=vec4(c,a);
#include <colorspace_fragment>
}`
  })
  const behind = side.clone(); behind.uniforms = { ...shared, clear: { value: 0.42 }, thick: { value: 0.8 } }; behind.side = T.BackSide
  const pane = (side, power) => new T.ShaderMaterial({
    transparent: true, depthWrite: false, ...side && { side }, uniforms: { power: { value: power }, mid: { value: new T.Vector2(1, 1) } },
    vertexShader: 'varying vec3 at,n;void main(){at=position;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 at,n;uniform float power;uniform vec2 half;
void main(){vec3 v=normalize(cameraPosition-at),m=normalize(n);float d=abs(dot(m,v)),bend=min(abs(m.x),abs(m.z));
float edge=pow(1.-d,2.5)*.5+smoothstep(.02,.35,bend)*.22+smoothstep(.1,.0,abs(atan(m.x,m.z)+.62))*.75;
float s=at.x+at.y*.55+half.x*.42,shine=0.;if(m.z>.99)shine=(smoothstep(.0,.03,s)-smoothstep(.95,.98,s))*.13+(smoothstep(1.2,1.23,s)-smoothstep(1.45,1.48,s))*.1;
gl_FragColor=vec4(1.,1.,1.,clamp((edge+shine+.02)*power,0.,1.));}`.replace(/\bhalf\b/g, 'mid')
  })
  const glass = pane(undefined, 1), rear = pane(T.BackSide, 0.55)
  const materials = { cream: enamel(colours.cream), orange: enamel(colours.orange), brass: metal('#f4bd55', { roughness: 0.25, metalness: 0.9 }), ink: enamel('#1a2c49', { roughness: 0.38 }), tray: wet(new T.MeshStandardMaterial({ color: '#bfe6f7', roughness: 0.75 })) }
  const plate = sign(200, 1024, (c, w, h, from, to) => {
    c.fillStyle = '#1a2c49'; c.fillRect(0, 0, w, h); c.textAlign = 'right'; c.textBaseline = 'middle'
    for (let v = Math.ceil(from * 2) / 2; v <= to; v += 0.5) {
      const y = h * (1 - (v - from) / (to - from)), whole = Number.isInteger(v)
      if (y < 40 || y > h - 30) continue
      c.fillStyle = v ? '#fdfbf5' : colours.orange; c.fillRect(w - (whole ? 58 : 38), y - (v ? 3 : 6), whole ? 58 : 38, v ? 6 : 12)
      if (whole) { c.font = `600 ${v ? 62 : 70}px Outfit, sans-serif`; c.fillText(v > 0 ? `+${v}` : String(v).replace('-', '−'), w - 74, y + 4) }
    }
  })
  const title = sign(760, 152, (c, w, h, dark) => {
    c.textAlign = 'right'; c.textBaseline = 'middle'; c.font = '600 118px Outfit, sans-serif'; c.lineJoin = 'round'
    c.lineWidth = 22; c.strokeStyle = dark ? 'rgba(15,44,71,.7)' : 'rgba(205,236,252,.75)'; c.strokeText('The market', w - 16, h * 0.54)
    c.fillStyle = dark ? '#fdfbf5' : colours.ink; c.fillText('The market', w - 16, h * 0.54)
  })
  const lamp = new T.PointLight('#ffe8c8', 0, 0, 1.6); lamp.position.set(-2.5, level + 3.4, 4.2); group.add(lamp)
  let set = null, shape = '', columns = 15, rows = 2, gap = 1.25, wide = 0, deepness = 0
  function assemble(box) {
    const slim = box.width / Math.max(1, box.height) < 1.35, key = slim ? 'slim' : 'long'
    if (key === shape) return false
    shape = key; columns = slim ? 8 : 15; rows = slim ? 4 : 2; gap = slim ? 1.02 : 1.2
    wide = (columns + 0.5) * pitch + 0.55; deepness = rows * gap + 0.45
    if (set) { group.remove(set); set.traverse(o => o.geometry?.dispose()) }
    set = new T.Group(); group.add(set)
    const loop = outline(wide, deepness, 0.42), put = (geometry, material, cast = true, order = 0) => { const m = new T.Mesh(geometry, material); m.castShadow = cast; m.receiveShadow = cast; m.renderOrder = order; set.add(m); return m }
    put(sweep(loop, slab(0.2, 0.15, 0.37, 0.09)), materials.orange)
    put(sweep(loop, bead(0.19, 0.37, 0.026), { closed: true }), materials.brass)
    put(sweep(loop, slab(0.22, 0.36, floor + 0.12, 0.1)), materials.cream)
    put(sweep(loop, [[-0.02, floor + 0.12], [-0.02, floor + 0.03], [-0.05, floor]], { cap: true }), materials.tray).castShadow = false
    const rim = level + 0.46
    put(sweep(loop, bead(0.03, rim, 0.05, 12), { closed: true }), materials.brass, false)
    const foot = lathe([[0, 0], [0.2, 0], [0.27, 0.03], [0.29, 0.08], [0.27, 0.16], [0.2, 0.2]], 28)
    for (const x of [-1, 1]) for (const z of [-1, 1]) put(foot, materials.ink).position.set(x * (wide / 2 - 0.35), 0, z * (deepness / 2 - 0.3))
    // glass and water, from back to front
    const wall = [[0.05, floor + 0.1], [0.05, rim]], mid = wide / 2; put(sweep(loop, wall), rear, false, 1); glass.uniforms.mid.value.x = mid
    const water = sweep(loop, [[0.02, floor + 0.02], [0.02, level]]); { const q = water.attributes.normal; for (let i = 0; i < q.count; i++) q.setY(i, i >= loop.length ? 1 : 0) }
    put(water, behind, false, 1); put(water, side, false, 3)
    const steps = 12, p = [], index = []
    for (let k = 0; k <= steps; k++) for (const [x, z, nx, nz] of loop) p.push((x + nx * 0.02) * k / steps, level, (z + nz * 0.02) * k / steps)
    for (let k = 0; k < steps; k++) for (let i = 0; i < loop.length; i++) { const a = k * loop.length + i, b = k * loop.length + (i + 1) % loop.length; index.push(a, b, a + loop.length, b, b + loop.length, a + loop.length) }
    put(build(p, p.map((_, i) => i % 3 === 1 ? 1 : 0), index), surface, false, 2)
    put(sweep(loop, wall), glass, false, 5)
    const words = new T.Mesh(new T.PlaneGeometry(1.9, 0.38), new T.MeshBasicMaterial({ map: title.texture, transparent: true, depthWrite: false, toneMapped: false })); words.renderOrder = 6
    words.position.set(wide / 2 - 0.42 - 0.98, level + 0.235, deepness / 2 + 0.07); set.add(words)
    // the scale: points a year, 0 is the water level
    const tall = level + high + 0.3 - floor, scale = new T.Group(); set.add(scale)
    const column = new T.Mesh(new T.RoundedBoxGeometry(0.66, tall + 0.24, 0.2, 4, 0.09), materials.cream); column.position.y = floor + tall / 2
    const face = new T.Mesh(new T.PlaneGeometry(0.5, tall), new T.MeshBasicMaterial({ map: plate.texture, toneMapped: false })); face.position.set(0, floor + tall / 2, 0.102)
    plate.paint((floor - level) / unit, (floor + tall - level) / unit)
    scale.add(shadows(column), face); scale.position.set(-wide / 2 - 0.42, 0, deepness / 2 - 0.28)
    if (slim) scale.visible = false
    const total = level + high + 0.86, tilt = slim ? 0.52 : 0.2
    Object.assign(api.view, { look: [slim ? 0 : -0.3, total * (slim ? 0.45 : 0.47), 0], tall: total * Math.cos(tilt) + deepness * Math.sin(tilt) * (slim ? 0.85 : 1), wide: wide + (slim ? 0.5 : 1.5), pitch: tilt, yaw: slim ? 0 : 0.06, swing: 0.35 })
    return true
  }

  // ---- state
  let state, shake = 0, seen = false, lit = null, busy = 0, mood = day
  /** Sorts each half by lead: the leaders on the left, and in the back rows, so that they hide nobody. */
  function arrange(jump) {
    for (const exit of [false, true]) posts.filter(p => p.exit === exit).sort((a, b) => b.s.costs[state.costs].lead - a.s.costs[state.costs].lead).forEach((p, k) => {
      const half = rows / 2, row = (exit ? half : 0) + Math.floor(k / columns), col = k % columns
      const x = (col - (columns - 1) / 2 + (row % 2 ? 0.25 : -0.25)) * pitch, z = (row - (rows - 1) / 2) * gap
      p.lane = x < p.x - 0.01 ? -0.36 : x > p.x + 0.01 ? 0.36 : 0; p.order = row * 0.5 + col
      p.from = [p.x, p.z]; p.to = [x, z]; p.move = jump ? 1 : 0
      if (jump) { p.x = x; p.z = z }
    })
  }
  const lead = p => level + p.s.costs[state.costs].lead * unit
  const bottom = p => p.own.length * ringTall
  const paintPosts = dt => {
    for (const p of posts) {
      const goal = tint.copy(paint[p.s.costs[state.costs].verdict]); if (!seen) goal.copy(paint.luck)
      if (lit === p.id && p.s.costs[state.costs].verdict === 'behind') goal.lerp(glow, 0.55)
      p.tone.lerp(goal, 1 - Math.exp(-9 * dt)); stem.setColorAt(p.i, p.tone); foot.setColorAt(p.i, p.tone)
    }
    stem.instanceColor.needsUpdate = foot.instanceColor.needsUpdate = true
  }
  const spot = new T.Vector3()
  const screen = (x, y, z) => { spot.set(x, y, z).project(api.camera); const w = document.documentElement.clientWidth, h = document.getElementById('world').clientHeight; return [(spot.x + 1) / 2 * w, (1 - spot.y) / 2 * h] }

  const api = {
    group, hot: [hits], view: { look: [0, 3, 0], tall: 6, wide: 13, yaw: 0, pitch: 0.2 },
    night(dark) {
      mood = dark ? night : day
      for (const k of ['water', 'deep', 'sheen']) shared[k].value.set(mood[k]).convertLinearToSRGB().convertSRGBToLinear()
      shared.clear.value = mood.clear; shared.thick.value = mood.thick; paint.behind.set(mood.behind); title.paint(dark); lamp.intensity = dark ? 42 : 0; lamp.visible = dark; materials.tray.color.set(dark ? '#4b86ad' : '#bfe6f7')
    },
    set(next) {
      const change = state && next.costs !== state.costs; state = { ...next }
      if (change) { arrange(false); for (const p of posts) p.wait = seen ? 0.05 + p.order * 0.035 : 0; busy = 3.5 }
    },
    point(id) { lit = id ?? null }, hop(id) { const p = byId.get(id); if (p) { p.hop = 0; busy = 1.5 } },
    over(hit) { on.over(hit?.instance === undefined ? null : posts[hit.instance].id) },
    press(hit) { if (hit.instance !== undefined) on.press(posts[hit.instance].id) },
    /** The top of a post on the screen, for the label. */
    where(id) { const p = byId.get(id); return screen(p.x, p.y[0] + (id === state.mix + (state.exit ? '-x' : '') ? 0.8 : 0.02), p.z) },
    nearest(x, y) {
      let best = null, near = 60
      for (const p of posts) { const [a, b] = screen(p.x, p.y[0] - 0.3, p.z), d = Math.hypot((a - x) * 1.4, Math.max(0, Math.abs(b - y) - 14)); if (d < near) { near = d; best = p.id } }
      return best
    },
    update(dt, time, { still, height }) {
      const area = stage.getBoundingClientRect(); if (assemble(area)) arrange(true)
      shared.time.value = time
      if (!seen && (still || area.top < height * 0.6 && area.bottom > height * 0.4)) { seen = true; busy = 4; for (const p of posts) p.wait = still ? 0 : 0.15 + p.order * 0.075 }
      busy = Math.max(0, busy - dt); shake = ease(shake, 0, 0.9, dt); shared.slosh.value = still ? 0 : shake

      let k = 0, b = 0; const stands = surface.uniforms.stand.value
      for (const p of posts) {
        p.wait -= dt; p.goal = seen ? lead(p) : level + 0.08
        const before = p.y[0]
        if (still) { p.y = [p.goal, 0]; p.move = 1; [p.x, p.z] = p.to }
        else if (p.wait <= 0) {
          p.y = spring(...p.y, p.goal, dt, 46, 8.5)
          if (p.move < 1) { p.move = Math.min(1, p.move + dt / 1.1); const m = smooth(p.move); p.x = mix(p.from[0], p.to[0], m); p.z = mix(p.from[1], p.to[1], m) + Math.sin(Math.PI * m) * p.lane }
          if ((before - level) * (p.y[0] - level) < 0 && Math.abs(p.y[1]) > 0.5) splash(p, p.y[1])
        }
        const top = p.y[0], under = top - bottom(p); p.fat = ease(p.fat, lit === p.id ? 1.13 : 1, 14, dt); p.hop += dt
        stands[p.i].set(p.x, p.z, top > level - 0.02 ? (under < level ? ring : body) * p.fat : 0)
        dummy.rotation.set(0, 0, 0); dummy.scale.set(p.fat, under - floor + 0.02, p.fat); dummy.position.set(p.x, under + 0.02, p.z); dummy.updateMatrix(); stem.setMatrixAt(p.i, dummy.matrix)
        dummy.scale.set(p.fat, 1, p.fat); dummy.position.y = floor; dummy.updateMatrix(); foot.setMatrixAt(p.i, dummy.matrix)
        dummy.position.y = under - 0.035; dummy.updateMatrix(); collar.setMatrixAt(p.i, dummy.matrix)
        if (p.exit) { dummy.position.y = under - 0.16; dummy.rotation.y = 0.35; dummy.updateMatrix(); buoys.setMatrixAt(b++, dummy.matrix) }
        p.own.forEach((_, j) => { // the first idea lies on top
          const up = p.own.length - 1 - j, t = clamp((p.hop - up * 0.07) / 0.55), leap = Math.sin(Math.PI * t)
          dummy.position.y = under + up * ringTall + leap * (0.35 + up * 0.28); dummy.rotation.set(leap * 0.25, t * Math.PI * 2, 0); dummy.updateMatrix(); rings.setMatrixAt(k++, dummy.matrix)
        })
        dummy.rotation.set(0, 0, 0); dummy.scale.set(1, top - floor + 0.1, 1); dummy.position.y = top + 0.1; dummy.updateMatrix(); hits.setMatrixAt(p.i, dummy.matrix)
      }
      for (const m of [stem, foot, collar, rings, buoys, hits]) m.instanceMatrix.needsUpdate = true
      hits.computeBoundingSphere(); paintPosts(still ? 9 : dt)

      const mine = byId.get(state.mix + (state.exit ? '-x' : '')), t = clamp(mine.hop / 0.55)
      flag.position.set(mine.x, mine.y[0] - 0.02 + Math.sin(Math.PI * t) * 1.1, mine.z)
      const p = cloth.attributes.position; for (let i = 0; i < p.count; i++) { const x = flat[i * 3], y = flat[i * 3 + 1]; p.setXYZ(i, x, y * (1 - x * 0.55), Math.sin(x * 8 - time * 4.2) * 0.07 * x * 1.6) } p.needsUpdate = true; cloth.computeVertexNormals()

      for (const r of ripple) r.z += dt
      let alive = 0; dummy.rotation.set(0, 0, 0)
      for (const d of drops) {
        d.t += dt; const y = level + d.vy * d.t - 4.9 * d.t * d.t
        if (d.t > 3 || !(y > level - 0.03)) { d.t = 9; continue }
        dummy.scale.setScalar(d.size); dummy.position.set(d.x + d.vx * d.t, y, d.z + d.vz * d.t); dummy.updateMatrix(); spray.setMatrixAt(alive++, dummy.matrix)
      }
      spray.count = alive; spray.visible = alive > 0; spray.instanceMatrix.needsUpdate = true
      if (api.camera && stage.isConnected) on.follow(seen)
    },
    busy: () => busy > 0
  }
  api.night(matchMedia('(prefers-color-scheme: dark)').matches); state = { mix: 'rcp', exit: false, costs: 'real' }
  assemble(stage.getBoundingClientRect()); arrange(true); paintPosts(9)
  return api
}
