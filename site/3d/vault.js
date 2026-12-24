// The vault. Two strategies are locked behind glass; each month has two empty sockets on the door, one per strategy.
// The pair for the next month is lit. Try to open it and it strains, leaks light and stays shut. A flip clock counts the real days.
import { T, clamp, colours, ease, mix, model, shadows, sign, smooth, spring } from './kit.js'
import { marbleColours, marbleShape, packed, paints, patch, turned, write } from './vault-kit.js'

const axis = 3.25, face = 0.9, stepAngle = Math.PI * 2 / 26.2                   // must match art-vault/vault.py
const rings = [{ r: 2.185, hole: 0.178 }, { r: 1.6, hole: 0.142 }]              // outer: the first strategy, inner: the second
const angle = i => stepAngle * (i + 1.05 + (i > 11 ? 1.1 : 0))                   // clockwise from the top
const spot = (i, k) => [Math.sin(angle(i)) * rings[k].r, Math.cos(angle(i)) * rings[k].r]
const clamps = [-24, 24, -56, 56, -124, 124, -152, 152].map(a => a * Math.PI / 180)
const wide = { look: [0.0, 3.0, 0.4], tall: 7.55, wide: 11.3, yaw: 0.2, pitch: 0.075 }
const narrow = { look: [0.14, 2.72, 0.4], tall: 8.55, wide: 7.35, yaw: 0.13, pitch: 0.16 }
const tan = Math.tan(12 * Math.PI / 180)                                          // half of the camera's 24 degrees
// Light made by hand still has to pass through the same film as everything else.
const film = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n'

export async function vault(on) {
  const [body, props] = await Promise.all([packed('vault'), model('tokens')]), kit = paints(), { baked, gloss, brass: brassPaint } = kit
  const group = new T.Group(), root = new T.Group(), door = new T.Group(), hot = []; group.add(root)
  body.traverse(o => { if (o.isMesh) o.material = baked[o.material.name] ?? o.material })
  root.add(shadows(body)); body.traverse(o => { if (o.material === baked.Steel) o.receiveShadow = false }); const part = name => body.getObjectByName(name), wheel = part('Wheel'), lock = part('Lock')
  door.position.set(0, axis, 0); root.add(door)
  // Everything on the door hangs from one hinge, so that the whole door can strain against its clamps.
  for (const [name, off] of [['Body', ['Steel', 'Navy']], ['Door', ['Navy', 'Brass']], ['Wheel', ['Steel', 'Orange']], ['Lock', ['Navy', 'Steel']]]) part(name).traverse(o => { if (o.isMesh && off.some(n => o.material === baked[n])) o.castShadow = false }) // small parts, their shadows are never seen
  const leaf = part('Door'); for (const o of [leaf, wheel, lock]) door.attach(o)
  const clampModel = part('Clamp'), clampMeshes = []; clampModel.removeFromParent()
  const mesh = (geometry, material, parent, x = 0, y = 0, z = 0, cast = true) => { const m = new T.Mesh(geometry, material); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m }

  // ---- the clamps: one shape, eight places
  const matrix = new T.Matrix4(), at = new T.Vector3(), turn = new T.Quaternion(), size = new T.Vector3(), euler = new T.Euler()
  clampModel.updateMatrixWorld(true); clampModel.traverse(o => { if (!o.isMesh) return; const g = o.geometry.clone(), all = new T.InstancedMesh(plain(g, o.matrixWorld), o.material, 8); all.castShadow = o.material === baked.Brass; all.receiveShadow = true; all.frustumCulled = false; door.add(all); clampMeshes.push(all) })
  function strain(power, time) {
    clamps.forEach((a, i) => {
      const shake = power * Math.sin(time * 61 + i * 2.4) * 0.018, out = power * (0.05 + 0.03 * Math.sin(time * 37 + i * 1.7)), r = 2.8 + shake
      matrix.compose(at.set(Math.sin(a) * r, Math.cos(a) * r, out), turn.setFromEuler(euler.set(0, 0, -a + shake * 1.6)), size.set(1, 1, 1)); for (const m of clampMeshes) m.setMatrixAt(i, matrix)
    })
    for (const m of clampMeshes) m.instanceMatrix.needsUpdate = true
  }
  strain(0, 0)

  // ---- sockets: a matte well with a dish that waits for a marble. The shadow of the rim is worked out per pixel.
  const bowl = turned([[1.05, 0.0], [1.0, -0.06], [0.98, -0.6], [0.92, -0.72], [0.78, -0.75], [0.7, -0.8], [0.45, -0.93], [0, -1.0]], 24).rotateX(Math.PI / 2)
  const socketPaint = kit.keep(new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, side: T.DoubleSide }), 0.35)
  socketPaint.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 well;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwell=position;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 well;').replace('#include <color_fragment>', `#include <color_fragment>
      float deep=-well.z,wide=length(well.xy),lit=smoothstep(1.1,.66,length(well.xy+vec2(-.16,.62)*deep));
      vec3 wall=mix(vec3(.030,.120,.235),vec3(.012,.045,.100),deep),dish=mix(vec3(.105,.270,.420),vec3(.060,.180,.310),smoothstep(.75,.0,wide));
      vec3 paint=mix(dish,wall,smoothstep(.70,.80,wide));
      paint*=1.-.45*smoothstep(.05,.0,abs(wide-.74));          // the seat's edge
      diffuseColor.rgb=paint*mix(.22,1.15,lit);`)
  }
  const cups = new T.InstancedMesh(bowl, socketPaint, 48); cups.receiveShadow = true; door.add(cups)
  // Brass rims are the outer ring and steel rims the inner one, the same as the shelves behind the glass.
  const rimShape = turned([[1.27, -0.02], [1.27, 0.08], [1.22, 0.14], [1.12, 0.14], [1.06, 0.07], [1.0, 0.04], [0.99, -0.08]], 24).rotateX(Math.PI / 2), rimPaint = [brassPaint({ roughness: 0.2 }), kit.shiny('#dfe8f0', { roughness: 0.2 })]
  const rims = rings.map(({ hole }, k) => { const all = new T.InstancedMesh(rimShape, rimPaint[k], 24); for (let i = 0; i < 24; i++) all.setMatrixAt(i, matrix.compose(at.set(...spot(i, k), face), turn.identity(), size.setScalar(hole))); all.receiveShadow = true; door.add(all); return all })
  const wells48 = hide => { for (let n = 0; n < 48; n++) cups.setMatrixAt(n, matrix.compose(at.set(...spot(n >> 1, n % 2), face), turn.identity(), size.setScalar(n >> 1 === hide ? 0 : rings[n % 2].hole))); cups.instanceMatrix.needsUpdate = true }
  const marble = new T.InstancedMesh(marbleShape(1), kit.keep(new T.MeshPhysicalMaterial({ roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.03 }), 0.75), 48); marble.castShadow = marble.receiveShadow = true; marble.frustumCulled = false; door.add(marble)
  // The month that comes next is still empty, like the others, but its rim shines gold. Never orange or white: those are results.
  const ember = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { power: { value: 1 } }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform float power;varying vec3 p;void main(){float w=length(p.xy);vec3 dish=mix(vec3(.16,.30,.42),vec3(.05,.11,.19),smoothstep(.0,.72,w)),wall=mix(vec3(1.5,1.08,.30),vec3(.22,.20,.16),smoothstep(.05,.8,-p.z));vec3 c=mix(dish,wall,smoothstep(.70,.80,w));c*=1.-.4*smoothstep(.05,.0,abs(w-.74));gl_FragColor=vec4(c*power,1.);${film}}` })
  const halo = sign(256, 256, (c, w) => { const g = c.createRadialGradient(w / 2, w / 2, w * 0.13, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(255,222,120,0)'); g.addColorStop(0.2, 'rgba(255,222,120,0)'); g.addColorStop(0.215, 'rgba(255,226,130,1)'); g.addColorStop(0.32, 'rgba(255,214,94,.62)'); g.addColorStop(0.6, 'rgba(255,205,80,.18)'); g.addColorStop(1, 'rgba(255,205,80,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w) }); halo.paint()
  const spill = new T.MeshBasicMaterial({ map: halo.texture, transparent: true, depthWrite: false, toneMapped: false })
  const lit = rings.map(({ hole }) => { const g = new T.Group(); const m = mesh(bowl, ember, g, 0, 0, 0, false); m.scale.setScalar(hole); m.receiveShadow = false; const h = mesh(new T.PlaneGeometry(hole * 6.4, hole * 6.4), spill, g, 0, 0, 0.004, false); h.renderOrder = 1; door.add(g); return g })
  const lamp = new T.PointLight('#ffdc84', 1, 1.7, 1.6); door.add(lamp)
  const hoverRing = mesh(new T.TorusGeometry(1.12, 0.12, 12, 40), new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), door, 0, 0, face + 0.02, false); hoverRing.visible = false

  // ---- lettering on the door
  const text = map => { const m = new T.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0, transparent: true, roughness: 0.6, depthWrite: false }); written.push(m); return m }, written = []
  const px = 1536, reach = 2.44, letters = sign(px, px, (c, w, h, months, next) => {
    const u = w / 2 / reach; c.translate(w / 2, h / 2); c.textAlign = 'center'; c.textBaseline = 'middle'
    months.forEach((m, i) => { const a = angle(i), r = 1.887 * u, low = Math.cos(a) < 0; c.save(); c.rotate(low ? a + Math.PI : a); write(c, 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[m % 100 - 1], 0, (low ? r : -r) + 0.01 * u, (i === next ? 0.165 : 0.142) * u, w, i === next ? '#fff1d6' : '#dcebf7'); c.restore() })
    for (const [i, y] of [[0, 2.17], [12, -2.17]]) write(c, String(Math.floor(months[i] / 100)), 0, -y * u, 0.27 * u, w, '#ffd48a')
    c.setTransform(1, 0, 0, 1, 0, 0)
  })
  mesh(new T.PlaneGeometry(reach * 2, reach * 2), text(letters.texture), door, 0, 0, face + 0.006, false).renderOrder = 2

  // ---- behind the glass: a deep, lit room with two shelves
  const coins = Array.from({ length: 7 }, () => new T.Vector4(0, 0, 0, 0)), back = -0.32
  const roomPaint = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { coins: { value: coins }, power: { value: 1 } }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform vec4 coins[7];uniform float power;varying vec3 p;
    float line(float x,float w){return smoothstep(w,0.,abs(x));}
    void main(){
      float r=length(p.xy);vec3 c;
      if(p.z<${(back + 0.02).toFixed(2)}){
        c=mix(vec3(.70,.32,.095),vec3(.17,.036,.009),smoothstep(.1,1.45,length(p.xy-vec2(.12,.30))));
        c*=1.-.45*line(r-1.04,.022)-.25*line(r-1.1,.014);float a=atan(p.y,p.x)*3.8197;c*=1.-.35*line(abs(fract(a)-.5)-.5,.03)*step(1.1,r);
        float s=0.;for(int i=0;i<7;i++){vec4 k=coins[i];if(k.z>0.)s=max(s,smoothstep(k.z*1.45,k.z*.75,length(p.xy-k.xy-vec2(.02,-.17)))*.62);}
        s=max(s,smoothstep(.12,.0,abs(p.y+.20))*.55);s=max(s,smoothstep(.13,.0,abs(p.y+.86))*.5);c*=1.-s;
      }else{
        float d=clamp((.87-p.z)/1.19,0.,1.);c=mix(vec3(1.1,.72,.34),vec3(.36,.085,.018),pow(d,.62));
        c*=.8+.2*smoothstep(-1.,1.,p.y);c*=1.-.5*line(fract(d*5.)-.5,.07);
      }
      gl_FragColor=vec4(c*power,1.);${film}
    }` })
  mesh(turned([[1.125, 0.89], [1.3, 0.84], [1.34, 0.72], [1.34, back + 0.12], [1.24, back + 0.015], [1.23, back], [0, back]], 56).rotateX(Math.PI / 2), roomPaint, door, 0, 0, 0, false).receiveShadow = false
  mesh(new T.TorusGeometry(1.155, 0.026, 8, 64), new T.MeshBasicMaterial({ color: '#fff0cc', toneMapped: false }), door, 0, 0, 0.845, false)
  const glowing = new T.PointLight('#ffc987', 3, 3.4, 1.5); glowing.position.set(-0.12, 0.78, 0.98); door.add(glowing)
  const shelf = [{ y: 0.0, s: 1.03, gap: 0.61, name: 'Outer ring' }, { y: -0.655, s: 0.77, gap: 0.45, name: 'Inner ring' }], shown = [], coinPaint = gloss('#ffffff', { vertexColors: true, roughness: 0.36 }, 0.5), shift = -0.13
  shelf.forEach(({ y, name }, k) => {
    const half = Math.sqrt(1.3 ** 2 - (y - 0.08) ** 2), board = mesh(new T.RoundedBoxGeometry(half * 2, 0.155, 0.62, 3, 0.022), k ? kit.shiny('#dfe8f0', { roughness: 0.26 }) : rimPaint[0], door, 0, y - 0.0775, 0.44, false); board.receiveShadow = false
    const tag = sign(768, 112, (c, w, h) => { c.fillStyle = k ? '#eef3f8' : '#ffd787'; c.beginPath(); c.roundRect(0, 0, w, h, 26); c.fill(); c.textAlign = 'center'; c.textBaseline = 'middle'; write(c, name, w / 2, h * 0.54, 96, w - 30, colours.ink) }); tag.paint()
    mesh(new T.PlaneGeometry(0.88, 0.128), new T.MeshBasicMaterial({ map: tag.texture, transparent: true, toneMapped: false }), door, shift * 0.6, y - 0.0775, 0.753, false)
  })
  const load = lists => {
    for (const x of shown) door.remove(x); shown.length = 0; const places = {}; let n = 0
    lists.forEach((list, k) => list.forEach((id, i) => { const { y, s, gap } = shelf[k], x = (i - (list.length - 1) / 2) * gap + shift; coins[n++].set(x, y + 0.28 * s, 0.28 * s, 0); (places[id] ??= []).push(new T.Matrix4().compose(new T.Vector3(x, y + 0.278 * s, 0.6), new T.Quaternion().setFromEuler(new T.Euler(Math.PI / 2 - 0.1, 0, 0)), new T.Vector3(s, s, s))) }))
    // All coins together are two shapes: painted parts, with their colours in the points, and metal parts.
    const painted = [], golden = [], shade = new T.Color()
    for (const id in places) { const token = props.getObjectByName(`Token_${id}`); token.updateMatrixWorld(true); const undo = token.matrixWorld.clone().invert(); token.traverse(o => {
      if (!o.isMesh) return
      const local = undo.clone().multiply(o.matrixWorld), metal = o.material.metalness > 0.9
      for (const m of places[id]) {
        const g = flat(o.geometry, m.clone().multiply(local)), n = g.attributes.position.count, own = g.attributes.color?.array, list = new Float32Array(n * 3); shade.copy(o.material.color)
        for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) list[i * 3 + k] = (metal ? 1 : [shade.r, shade.g, shade.b][k]) * (own ? own[i * 3 + k] : 1)
        g.setAttribute('color', new T.BufferAttribute(list, 3)); for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(name)) g.deleteAttribute(name); (metal ? golden : painted).push(g)
      }
    }) }
    for (const [list, paint] of [[painted, coinPaint], [golden, baked.Brass]]) if (list.length) shown.push(mesh(T.mergeGeometries(list), paint, door, 0, 0, 0, false))
  }
  // Thick glass: a cut edge that catches light, a dome, and the studio's window in it.
  const cap = 0.27, a = 1.12, big = (a * a + cap * cap) / (2 * cap), domeShape = new T.SphereGeometry(big, 56, 16, 0, Math.PI * 2, 0, Math.asin(a / big)).translate(0, cap - big, 0).rotateX(Math.PI / 2)
  const pane = mesh(domeShape, new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec3 n,v,p;void main(){p=position;vec4 q=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-q.xyz;gl_Position=projectionMatrix*q;}', fragmentShader: `varying vec3 n,v,p;
    float box(vec2 q,vec2 b,float s){vec2 d=smoothstep(b+s,b-s,abs(q));return d.x*d.y;}
    void main(){vec3 N=normalize(n),V=normalize(v),R=reflect(-V,N);float f=1.-abs(dot(N,V)),r=length(p.xy);
      vec2 q=R.xy-vec2(-.50,.44);q=vec2(q.x+q.y*.18,q.y);float win=box(q,vec2(.17,.25),.03)*(1.-.75*smoothstep(.026,.012,abs(q.x+.01)))*(1.-.75*smoothstep(.026,.012,abs(q.y)));
      float low=box(R.xy-vec2(.52,-.46),vec2(.05,.28),.05)*.45,edge=smoothstep(1.02,1.11,r)*.42+smoothstep(.030,.0,abs(r-1.035))*.28;
      float o=clamp(win*.28+low+edge+.4*pow(f,3.),0.,.8);gl_FragColor=vec4(mix(vec3(1.),vec3(.62,.93,.92),clamp(edge*1.6,0.,1.)),o);${film}}` }), door, 0, 0, face + 0.105, false)
  pane.receiveShadow = false; pane.renderOrder = 4

  // ---- what happens when somebody pulls: light in the gap, rays and dust
  const gapPaint = new T.MeshBasicMaterial({ color: '#ffe2a6', side: T.DoubleSide, toneMapped: false }), leak = mesh(new T.CylinderGeometry(2.69, 2.69, 0.36, 72, 1, true).rotateX(Math.PI / 2), gapPaint, root, 0, axis, 0.6, false); leak.receiveShadow = false
  const rays = mesh(new T.RingGeometry(2.62, 4.7, 96, 6), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { open: { value: 0 }, time: { value: 0 } }, vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform float open,time;varying vec2 p;void main(){float a=atan(p.y,p.x),r=(length(p)-2.7)/1.95,s=.5+.5*sin(a*23.+sin(a*7.+time*2.)*2.),q=.5+.5*sin(a*41.-time*3.);float o=(.30+.7*s*s*(.55+.45*q))*pow(clamp(1.-r/(.35+.65*s),0.,1.),1.7)*smoothstep(3.7,2.7,p.y);gl_FragColor=vec4(1.,.90,.62,o*open*.9);}` }), root, 0, axis, 0.56, false)
  rays.receiveShadow = false; rays.visible = leak.visible = false; rays.renderOrder = 3
  const puff = sign(64, 64, (c, w) => { const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(255,247,230,1)'); g.addColorStop(0.45, 'rgba(255,241,216,.8)'); g.addColorStop(1, 'rgba(255,236,205,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w) }); puff.paint()
  const specks = 64, dust = new T.InstancedMesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: puff.texture, transparent: true, depthWrite: false, toneMapped: false }), specks), grains = Array.from({ length: specks }, (_, i) => { const rnd = n => { const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x) }; return { a: (rnd(1) - 0.5) * 2.7, start: i < 22 ? 0.75 + rnd(2) * 0.8 : 1.62 + rnd(2) * 0.12, side: (rnd(3) - 0.5) * (i < 22 ? 0.35 : 1.7), out: 0.3 + rnd(4) * (i < 22 ? 0.4 : 1.3), up: i < 22 ? 0 : rnd(5) * 1.1, size: 0.09 + rnd(6) ** 2 * 0.36, long: 0.9 + rnd(7) * 0.7 } })
  dust.visible = false; dust.frustumCulled = false; dust.renderOrder = 5; root.add(dust)

  // ---- the padlock's plate
  const plate = sign(512, 430, (c, w, h, day, rest) => { c.textAlign = 'center'; c.textBaseline = 'middle'; write(c, 'Locked', w / 2, h * 0.2, 80, w * 0.6, '#ffd48a'); write(c, day, w / 2, h * 0.52, 154, w - 44, '#ffffff'); write(c, rest, w / 2, h * 0.82, 80, w * 0.6, '#ffffff') })
  mesh(new T.PlaneGeometry(0.9, 0.756), text(plate.texture), lock, 0, -1.055, 0.287, false)

  // ---- the flip clock
  const clock = new T.Group(), cream = gloss('#fbf6ec'), orange = gloss('#ff5c08'), brass = brassPaint(), ink = gloss('#0d2a4a', { roughness: 0.42, clearcoat: 0.5 }); group.add(clock)
  const cw = 1.02, ch = 1.46, r = 0.13, gap = 0.1, atlas = sign(1408, 200, (c, w, h) => { c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); for (let i = 0; i < 10; i++) write(c, String(i), (i + 0.5) * 128, h * 0.545, 186, 128, colours.ink); const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(94,70,36,0)'); g.addColorStop(0.495, 'rgba(94,70,36,.17)'); g.addColorStop(0.505, 'rgba(94,70,36,.02)'); g.addColorStop(1, 'rgba(94,70,36,.10)'); c.fillStyle = g; c.fillRect(0, 0, w, h) }); atlas.paint()
  const outline = () => { const s = new T.Shape(), x = cw / 2, y = ch / 2, g = 0.012; s.moveTo(-x, g); s.lineTo(x, g); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, g); return s }
  const thick = 0.045, slab = new T.ExtrudeGeometry(outline(), { depth: thick - 0.006, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -thick / 2 + 0.003), edge = gloss('#e4d3b4', { roughness: 0.6, clearcoat: 0 }, 0.4)
  const half = (up, back) => { // one half of a card, with round outer corners
    const s = outline(), shape = new T.ShapeGeometry(s, 8), p = shape.attributes.position, n = shape.attributes.normal; if (!up) for (let i = 0; i < p.count; i++) p.setY(i, -p.getY(i))
    const base = Array.from({ length: p.count }, (_, i) => [p.getX(i) / cw + 0.5, p.getY(i) / ch + 0.5])
    if (up === !!back) { const index = shape.index; for (let i = 0; i < index.count; i += 3) { const q = index.getX(i); index.setX(i, index.getX(i + 1)); index.setX(i + 1, q) } }
    if (back) { for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 0, -1); for (let i = 0; i < p.count; i++) p.setZ(i, -thick / 2) } else if (up) for (let i = 0; i < p.count; i++) p.setZ(i, thick / 2)
    return { shape, digit(d) { const uv = shape.attributes.uv; base.forEach(([u, v], i) => uv.setXY(i, d === null ? 0.002 : (d + mix(0.04, 0.96, u)) / 11, d === null ? 0.01 : mix(0.02, 0.98, v))); uv.needsUpdate = true } }
  }
  const cards = gloss('#ffffff', { map: atlas.texture, emissiveMap: atlas.texture, emissive: '#ffd9a0', emissiveIntensity: 0, roughness: 0.42, clearcoat: 0.6 }, 0.5), wells = []
  const label = sign(1024, 172, (c, w, h, text) => { c.textAlign = 'center'; c.textBaseline = 'middle'; write(c, text, w / 2, h * 0.52, 118, w - 20, '#ffd48a') }), words = new T.MeshBasicMaterial({ map: label.texture, transparent: true, toneMapped: false, depthWrite: false })
  function build(count) {
    clock.clear(); wells.length = 0; const inner = count * cw + (count - 1) * gap, w = inner + 0.52, h = 2.42, lift = 0.24
    const name = mesh(new T.PlaneGeometry(w - 0.7, (w - 0.7) * 0.168), words, clock, 0, lift + 0.375, 0.52, false); name.renderOrder = 1
    const box = mesh(new T.RoundedBoxGeometry(w, h, 0.95, 6, 0.24), cream, clock, 0, lift + h / 2, 0); box.receiveShadow = true
    mesh(new T.RoundedBoxGeometry(w - 0.24, h - 0.3, 0.1, 4, 0.05), brass, clock, 0, lift + h / 2, 0.45); mesh(new T.RoundedBoxGeometry(w - 0.31, h - 0.37, 0.1, 4, 0.04), ink, clock, 0, lift + h / 2, 0.462)
    const feet = [], bits = []
    for (const s of [-1, 1]) {
      feet.push(new T.CapsuleGeometry(0.13, 0.72, 6, 16).rotateX(Math.PI / 2).scale(1.25, 1, 1).translate(s * (w / 2 - 0.36), 0.13, 0))
      bits.push(turned([[0, 0], [0.2, 0], [0.24, 0.03], [0.24, 0.13], [0.21, 0.17], [0, 0.17]], 28).rotateZ(-s * Math.PI / 2).translate(s * (w / 2 - 0.01), lift + h / 2, 0))
    }
    clock.add(patch(w + 1.1, 2.3, 0.6))
    for (let i = 0; i < count; i++) {
      const well = new T.Group(); well.position.set((i - (count - 1) / 2) * (cw + gap), lift + h / 2 + 0.19, 0.53); clock.add(well)
      const parts = { top: half(true), bottom: half(false), front: half(true), back: half(true, true) }, m = {}
      for (const k in parts) { parts[k].digit(null); m[k] = mesh(parts[k].shape, cards, well, 0, 0, 0, false) }
      const leaf2 = new T.Group(); leaf2.add(m.front, m.back); mesh(slab, edge, leaf2); m.front.position.z = 0.0005; leaf2.position.z = thick / 2 + 0.002; well.add(leaf2)
      const dim = mesh(new T.PlaneGeometry(cw, ch / 2).translate(0, -ch / 4, 0), new T.MeshBasicMaterial({ color: '#0b2745', transparent: true, opacity: 0, depthWrite: false }), well, 0, 0, 0.003, false); dim.visible = false
      for (const s of [-1, 1]) bits.push(new T.CylinderGeometry(0.04, 0.04, 0.1, 14).rotateZ(Math.PI / 2).translate(well.position.x + s * (cw / 2 - 0.02), well.position.y, 0.56))
      wells.push({ parts, leaf: leaf2, dim, now: null, queue: [], t: 1 })
    }
    mesh(T.mergeGeometries(feet), orange, clock); mesh(T.mergeGeometries(bits), brass, clock)
  }
  const settle = w => { w.parts.top.digit(w.now); w.parts.bottom.digit(w.now); w.parts.front.digit(w.now); w.parts.back.digit(w.now); w.leaf.rotation.x = 0; w.t = 1; w.dim.visible = false }
  const digits = text => [...text].forEach((d, i) => { const w = wells[i]; w.queue = []; w.now = Number(d); settle(w) })
  let number = null, waited = 0
  /** Shows the number. The first time it starts one day away and turns once, so that it is right within a second. */
  function count(days, still) {
    const text = String(days).padStart(2, '0'); if (number === text) return
    if (wells.length !== text.length) { build(text.length); digits(text) }
    number = text; if (still) digits(text); else [...text].forEach((d, i) => { if (wells[i].now !== Number(d)) wells[i].queue = [Number(d)] })
  }
  function prepare(days, before) { const a = String(days).padStart(2, '0'), b = String(before).padStart(2, '0'); build(a.length); digits(a.length === b.length && !calm ? b : a) }
  /** The clock stands on the floor exactly where the page keeps a place free for it, at the size of that place. */
  function stand(height) {
    const hole = api.hole?.getBoundingClientRect(), b = api.stage.getBoundingClientRect(); clock.visible = !!hole?.height && wells.length > 0; if (!clock.visible) return
    const base = small ? narrow : wide, focal = height / (2 * tan), far = focal / Math.min(b.height / base.tall, b.width / base.wide), { yaw, pitch, look } = base
    const from = [look[0] + Math.sin(yaw) * Math.cos(pitch) * far, look[1] + Math.sin(pitch) * far, look[2] + Math.cos(yaw) * Math.cos(pitch) * far]
    const dx = hole.left + hole.width / 2 - b.left - b.width / 2, dy = hole.bottom - hole.height * 0.05 - b.top - b.height / 2
    const ray = [-Math.sin(yaw) * Math.cos(pitch) * focal + Math.cos(yaw) * dx + Math.sin(yaw) * Math.sin(pitch) * dy, -Math.sin(pitch) * focal - Math.cos(pitch) * dy, -Math.cos(yaw) * Math.cos(pitch) * focal - Math.sin(yaw) * dx + Math.cos(yaw) * Math.sin(pitch) * dy]
    if (ray[1] > -1) return; const t = -from[1] / ray[1]
    clock.position.set(from[0] + ray[0] * t, 0, from[2] + ray[2] * t); clock.scale.setScalar(t * Math.min(hole.width / (wells.length * (cw + gap) + 0.86), hole.height / 2.86)); clock.rotation.y = Math.atan2(-ray[0], -ray[2]) + 0.12
    return hole.top > -20 && hole.top + hole.height * 0.55 < height
  }

  // ---- floor
  const shade = patch(7.6, 5.2, 0.7); shade.position.z = 0.1; root.add(shade)

  // ---- things to press
  const nothing = new T.MeshBasicMaterial({ visible: false }), touch = (geometry, action, parent, x, y, z) => { const m = new T.Mesh(geometry, nothing); m.position.set(x, y, z); m.userData.action = action; parent.add(m); hot.push(m); return m }
  const pads = new T.InstancedMesh(new T.CircleGeometry(0.27, 12), nothing, 48); for (let n = 0; n < 48; n++) { const [x, y] = spot(n >> 1, n % 2); pads.setMatrixAt(n, matrix.makeTranslation(x, y, face + 0.05)) } pads.userData.action = { socket: true }; pads.computeBoundingSphere(); door.add(pads); hot.push(pads)
  // With a finger the wheel is only tapped, so that the page can still scroll.
  touch(new T.CylinderGeometry(1.38, 1.38, 0.3, 24).rotateX(Math.PI / 2), { wheel: true, drag: !matchMedia('(pointer: coarse)').matches }, door, 0, 0, 1.2)
  touch(new T.CylinderGeometry(2.85, 2.85, 1.6, 32).rotateX(Math.PI / 2), { tug: true }, door, 0, 0, 0)
  touch(new T.BoxGeometry(1.3, 1.7, 0.6), { tug: true }, lock, 0, -0.85, 0)

  // ---- state
  let dimmed = 1, small = false, slots = [], calm = true, seen = false, spin = [0, 0], swing = [0, 0], rock = [0, 0], pull = [0, 0], held = null, hover = null, hoverSize = 0, clockHop = [0, 0], since = 0, idle = 6, now = -1, show = -1, open = 0, far = 0
  const view = { ...wide, look: [...wide.look], swing: 0.8 }, anchor = new T.Vector3()
  const rattle = (power = 1) => { spin[1] += 5.5 * power; pull[1] += 1.5 * power; rock[1] += 0.55 * power; swing[1] += 5 * power; idle = 0 }

  /** The show: the wheel spins until it hits the bolts, the door strains, light leaks out, and it slams shut again. */
  const slam = 1.62, over = 3.4
  function perform(dt) {
    if (show < 0) return
    const before = show; show += dt
    far = show < 0.6 ? 5.2 * (1 - (1 - show / 0.6) ** 2) : show < slam ? 5.2 + 0.05 * Math.sin(show * 70) : mix(5.2, Math.PI * 2, smooth((show - slam) / 0.7))
    if (before < 0.6 && show >= 0.6) { rock[1] += 0.35; swing[1] += 3 }
    open = show < 0.6 ? 0 : show < slam ? smooth((show - 0.6) / 0.6) * (0.9 + 0.1 * Math.sin(show * 47)) : Math.max(0, 1 - (show - slam) / 0.07)
    if (before < slam && show >= slam) { rock[1] -= 0.75; swing[1] += 5; pull[1] -= 1.2; clockHop[1] += 1.6; on.shut?.() }
    dust.visible = show > 0.7 && show < over
    if (dust.visible) { grains.forEach((g, i) => {
      const t = clamp((show - g.start) / g.long), s = t <= 0 || t >= 1 ? 0 : g.size * Math.min(1, t * 7) * (1 - t) ** 0.5 * (1 + t * 1.4), sec = Math.max(0, show - g.start)
      matrix.compose(at.set(Math.sin(g.a) * 2.86 + g.side * sec, Math.max(0.5, axis + Math.cos(g.a) * 2.86 + g.up * sec - 2.3 * sec * sec), 0.75 + g.out * sec), turn.identity(), size.setScalar(s)); dust.setMatrixAt(i, matrix)
    }); dust.instanceMatrix.needsUpdate = true }
    if (show >= over) { show = -1; far = 0; open = 0; dust.visible = false }
  }

  const api = {
    group, hot, view,
    night(dark) {
      api.sun.shadow.normalBias = 0.045; kit.night(dark); if (dark) { api.sun.intensity = 1.4; api.sun.color.set('#ffdcb0'); api.scene.environmentIntensity = 0.95 }
      for (const m of written) m.emissiveIntensity = dark ? 0.55 : 0
      cards.emissiveIntensity = dark ? 0.3 : 0; roomPaint.uniforms.power.value = dark ? 0.86 : 1.12; dimmed = dark ? 0.8 : 1
    },
    set(next) { // { slots, strategies: letters per ring, days, locked: ['23 Dec', '2026'] }
      slots = next.slots; load(next.strategies); plate.paint(...next.locked)
      now = slots.findIndex(s => s.next); letters.paint(slots.map(s => s.month), now); wells48(now); lit.forEach((m, k) => { m.visible = now >= 0; if (now >= 0) m.position.set(...spot(now, k), face) }); if (now >= 0) lamp.position.set(Math.sin(angle(now)) * 1.95, Math.cos(angle(now)) * 1.95, face + 0.3)
      for (let n = 0; n < 48; n++) marble.setColorAt(n, slots[n >> 1].scores ? marbleColours[slots[n >> 1].scores[n % 2]] : marbleColours.behind); marble.instanceColor.needsUpdate = true; marble.count = slots.filter(s => s.scores).length * 2; marble.visible = marble.count > 0
    },
    days(n, text, before) { api.number = n; api.before = before; label.paint(text); if (number !== null) count(n, calm) },
    begin(still) { seen = true; calm = still; prepare(api.number, api.before) },
    /** Somebody tries to open it. */
    tug(still) { if (still) return on.shut?.(); if (show < 0 || show > slam + 0.4) { show = 0; far = 0; idle = 0; spin = [0, 0] } },
    over(hit) { const n = hit?.action.socket ? hit.instance : null; if (n !== hover) { hover = n; on.socket(n === null ? null : n >> 1) } },
    press(hit) { if (hit.action.socket) { hover = hit.instance; on.socket(hit.instance >> 1, true) } else if (!hit.action.drag) on.tug() },
    drag(phase, hit, { dx, dy, tap }) {
      if (phase === 'start') { held = 0; return }
      // It gives a little, like a real locked wheel, and no more.
      if (phase === 'move') { const far = dx - dy * 0.4; held = Math.sign(far) * 0.42 * (1 - Math.exp(-Math.abs(far) / 90)); return }
      const strong = Math.abs(held) > 0.12; held = null; if (tap || strong) on.tug()
    },
    /** Where to hang a note: above a socket, or in front of the foot, where it hides nothing. In the units of this scene. */
    anchor: i => i === null ? anchor.set(0, small ? 0.12 : 0.34, 1.8).applyMatrix4(root.matrixWorld) : anchor.set(spot(i, 0)[0], axis + spot(i, 0)[1] + 0.2, 1).applyMatrix4(root.matrixWorld),
    /** A point on the door for a callout: a socket of a ring. */
    mark: (i, k) => anchor.set(...spot(i, k), face).applyMatrix4(door.matrixWorld),
    middle: () => anchor.set(0, 0, face).applyMatrix4(door.matrixWorld),
    get next() { return now }, get small() { return small },
    busy: () => !seen || since < 3 || show >= 0 || wells.some(w => w.queue.length || w.t < 1),
    update(dt, time, { still, height, real }) {
      const box = api.stage.getBoundingClientRect(), tight = small = box.width < box.height * 1.25, base = tight ? narrow : wide
      for (const k of ['tall', 'wide', 'yaw', 'pitch']) view[k] = base[k]; for (let i = 0; i < 3; i++) view.look[i] = base.look[i]
      root.position.x = tight ? 0 : 1.72; root.rotation.y = tight ? -0.14 : -0.26
      const near = stand(height); if (seen && near && number === null) { waited += real; if (still || waited > 0.22) count(api.number, still) }
      if (seen) since += still ? 9 : real
      if (still) { show = -1; open = far = 0; dust.visible = false; spin = [0, 0]; swing = [0, 0]; rock = [0, 0]; pull = [0, 0] } else {
        spin = held !== null ? [ease(spin[0], held, 24, dt), 0] : spring(...spin, 0, dt, 260, 11); swing = spring(...swing, 0, dt, 26, 1.5); rock = spring(...rock, 0, dt, 520, 10); pull = spring(...pull, 0, dt, 620, 17)
        // Now and then it stirs by itself, to show that it can be touched.
        idle += dt; if (seen && idle > 9 && held === null && show < 0) { rattle(0.22); idle = 1 }
        perform(real)
      }
      wheel.rotation.z = -spin[0] - far; const out = Math.max(-0.012, pull[0]) + open * 0.085; door.position.z = out; door.rotation.y = -open * 0.02
      strain(open + Math.min(0.5, Math.abs(pull[0]) * 6), time)
      leak.visible = rays.visible = open > 0.02; if (rays.visible) { rays.material.uniforms.open.value = open; rays.material.uniforms.time.value = time }
      glowing.intensity = (1.9 + open * 2.4) * dimmed; for (const k of ['tall', 'wide']) view[k] *= 1 - 0.045 * open
      lock.rotation.z = swing[0] * 0.5 + spin[0] * 0.12 + open * 0.03 * Math.sin(time * 53); lock.rotation.x = -Math.abs(swing[0]) * 0.12
      root.rotation.z = rock[0]; root.position.y = Math.abs(rock[0]) * 1.5
      const breath = still ? 0.6 : 0.5 + 0.5 * Math.sin(time * 2.1); ember.uniforms.power.value = 0.92 + 0.22 * breath; spill.opacity = (0.62 + 0.3 * breath) * dimmed; lamp.intensity = now < 0 ? 0 : (0.75 + 0.5 * breath) * dimmed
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
        if (w.t >= 1 && w.queue.length) { const to = w.queue.shift(); w.next = to; w.parts.top.digit(to); backwards(w.parts.back, to); w.parts.front.digit(w.now); w.parts.bottom.digit(w.now); w.t = 0 }
        if (w.t < 1) { w.t = Math.min(1, w.t + real / 0.5); w.leaf.rotation.x = Math.PI * w.t ** 2.2; if (w.t >= 1) { w.now = w.next; settle(w); clockHop[1] += 0.7 } }
        w.dim.visible = w.t < 1; w.dim.material.opacity = 0.42 * smooth(w.leaf.rotation.x / 1.7)
      }
      clockHop = still ? [0, 0] : spring(...clockHop, 0, dt, 420, 14); clock.position.y = Math.max(0, clockHop[0])
      on.moved?.()
    }
  }
  /** The back of a falling flap shows the lower half of the new number, upside down until it lands. */
  function backwards(card, d) { const uv = card.shape.attributes.uv, p = card.shape.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (d + mix(0.04, 0.96, p.getX(i) / cw + 0.5)) / 11, mix(0.02, 0.98, 0.5 - p.getY(i) / ch)); uv.needsUpdate = true }
  return api
}

/** Moves a packed shape into plain numbers, so that it can be repeated with one matrix per copy. */
const plain = (geometry, move) => flat(geometry, move).translate(0, -6.05, 0) // the model's clamp sits at twelve o'clock
function flat(geometry, move) {
  const g = new T.BufferGeometry(); g.setIndex(geometry.index)
  for (const [name, a] of Object.entries(geometry.attributes)) { const list = new Float32Array(a.count * 3); if (name === 'uv') continue; for (let i = 0; i < a.count; i++) { list[i * 3] = a.getX(i); list[i * 3 + 1] = a.getY(i); list[i * 3 + 2] = a.getZ(i) } g.setAttribute(name, new T.BufferAttribute(list, 3)) }
  return g.applyMatrix4(move)
}
