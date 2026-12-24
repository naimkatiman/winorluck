// The field of 30: a glass tank of water. The water level is the market, each post is one strategy, and the top of a post is its real lead.
import { T, clamp, colours, ease, enamel, metal, mix, random, shadows, sign, smooth, spring } from './kit.js'
import { costNames, signed } from '../view.js'
import { beneath, beneathGLSL, causticGLSL, pool, spill, wavesGLSL } from './pool.js'
import { sound } from './sound.js'

const unit = 0.72                 // height of one point a year
const pitch = 0.8, body = 0.235, ring = 0.33, ringTall = 0.2, buoyTall = 0.2
const floor = 0.6                 // top of the tray inside the tank
const columns = 15, wide = (columns + 0.5) * pitch + 0.7, deepness = 3.5, corner = 0.5, lanes = [-0.86, 0.42]
const letters = ['r', 'c', 'p', 'q']
const day = { water: '#2bbdea', deep: '#08509f', sky: '#b4e6fc', top: '#ffffff', behind: '#22395a' }
const night = { water: '#1f86ba', deep: '#07345f', sky: '#2f6a96', top: '#cfe6f6', behind: '#1b3a5e' }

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

/** The colour of the water itself, d below the surface. */
const bodyGLSL = `uniform vec3 water,deep;vec3 blue(float d){return mix(water,deep,1.-exp(-max(d,0.)*.5));}`
const gapGLSL = `uniform vec3 box;float gap(vec2 p){vec2 q=abs(p)-box.xy+box.z;return length(max(q,0.))+min(max(q.x,q.y),0.)-box.z;}`
const finish = `#include <tonemapping_fragment>
#include <colorspace_fragment>`

export function tank(results, on) {
  const group = new T.Group(), stage = on.stage
  const every = results.strategies.flatMap(x => Object.values(x.costs).map(c => c.lead)), count = results.strategies.length
  const depth = Math.max(1.6, -Math.min(...every) * unit + ringTall + buoyTall + 0.34), high = Math.max(0.9, Math.max(...every) * unit), level = floor + depth, rim = level + 0.7
  const waves = pool(wide, deepness), bend = new T.Vector2(0.19, 0)
  const colour = () => ({ value: new T.Color() })
  const shared = { time: { value: 0 }, level: { value: level }, pool: { value: waves.texture }, poolSize: { value: waves.size }, water: colour(), deep: colour(), sky: colour(), top: colour(), dive: { value: 0 }, bend: { value: bend }, box: { value: new T.Vector3(wide / 2 + 0.02, deepness / 2 + 0.02, corner) }, dim: { value: 1 } }
  const stand = { value: Array.from({ length: count }, () => new T.Vector4()) }, hue = { value: Array.from({ length: count }, () => new T.Vector4()) }, bark = { value: Array.from({ length: count }, () => new T.Color()) }

  /** Everything that stands in the water: wet above the line, lit by dancing light below it, with its own colour kept strong. */
  const wet = (material, floorToo) => {
    material.onBeforeCompile = s => {
      Object.assign(s.uniforms, shared, floorToo && { stand })
      for (const k of ['vertex', 'fragment']) s[k + 'Shader'] = s[k + 'Shader'].replace(`#include <normal_pars_${k}>`, 'centroid varying vec3 vNormal;').replace('varying vec3 vViewPosition;', 'centroid varying vec3 vViewPosition;')
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 at;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 spot=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nspot=instanceMatrix*spot;\n#endif\nat=(modelMatrix*spot).xyz;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 at;uniform float dive,dim;${floorToo ? `uniform vec4 stand[${count}];` : ''}${wavesGLSL}${bodyGLSL}${causticGLSL}`)
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nfloat under=level+wave(at.xz)-at.y;if(dive>.5?under<-.012:under>.12)discard;')
        // Without this the clear coat draws a dark hairline round every post.
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat*=smoothstep(.02,.3,abs(dot(normal,normalize(vViewPosition))));\n#endif')
        .replace('#include <opaque_fragment>', `#include <opaque_fragment>

if(under>0.){vec3 c=gl_FragColor.rgb;float grey=dot(c,vec3(.3,.59,.11));c=max(mix(vec3(grey),c,1.13),0.);float most=max(c.r,max(c.g,c.b)),vivid=smoothstep(.25,.85,(most-min(c.r,min(c.g,c.b)))/(most+.001))*smoothstep(.12,.4,most);
float far=clamp((1.6-at.z)/3.2,0.,1.);c*=mix(vec3(1.),vec3(.02,.5,.66),(1.-exp(-.15-under*.6-far*.45))*(1.-vivid*.72));
${floorToo ? `float foot=0.;for(int i=0;i<${count};i++){vec2 e=at.xz-stand[i].xy;foot=max(foot,exp(-max(length(e+vec2(-.1,.06))-.3,0.)*5.));}c*=1.-.62*foot;
float web=caustic(at.xz*1.3)*1.4;c+=(c*1.5+vec3(.1,.3,.34))*web*dim;`
          : `float web=caustic(vec2(at.x+at.z*.5,at.z*.6-at.y*.62)*1.7);c+=(c*1.1+vec3(.012,.05,.07))*web*exp(-under*.32)*smoothstep(0.,.25,under)*dim;`}
c=mix(c,blue(under),(.05+far*.16)*(1.-vivid*.6));c+=water*.22*exp(-under*9.);gl_FragColor.rgb=c;}
else gl_FragColor.rgb*=1.-.22*smoothstep(-.1,-.0,under);`)
    }
    return material
  }

  // ---- the posts
  const dummy = new T.Object3D(), tint = new T.Color(), glow = new T.Color('#4d9be0')
  const paint = { won: new T.Color(colours.orange), unproven: new T.Color(colours.orange), luck: new T.Color(colours.cream), behind: new T.Color() }
  const posts = results.strategies.map((s, i) => ({ s, i, id: s.id, exit: s.exit, own: letters.filter(l => s.id.split('-')[0].includes(l)), x: 0, z: 0, y: [level, 0], goal: level, wait: 0, tone: new T.Color(), fat: 1, hop: 9, drip: 0 }))
  const byId = new Map(posts.map(p => [p.id, p]))
  const many = (geometry, material, n) => { const mesh = new T.InstancedMesh(geometry, material, n); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); group.add(mesh); return mesh }

  const glossy = { roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 }, satin = { roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.22 }
  const stem = many(new T.CylinderGeometry(body, body, 1, 24, 1, true).translate(0, -0.5, 0), wet(new T.MeshPhysicalMaterial(satin)), count)
  const foot = many(lathe([[0.36, 0], [0.36, 0.035], [0.345, 0.06], [0.3, 0.078], [0.262, 0.11], [0.235, 0.17]], 24), wet(new T.MeshPhysicalMaterial(satin)), count)
  const collar = many(lathe(Array.from({ length: 9 }, (_, i) => { const a = -Math.PI / 2 + i / 8 * Math.PI; return [0.236 + Math.cos(a) * 0.036, Math.sin(a) * 0.03] }), 24), wet(metal(colours.brass, { roughness: 0.2 })), count)
  const puck = lathe([[0.2, 0], [0.285, 0.004], [0.315, 0.022], [0.329, 0.055], [0.33, 0.1], [0.324, 0.14], [0.302, 0.17], [0.262, 0.186], [0.18, 0.195], [0.08, 0.199], [0, ringTall]], 22)
  shade(puck, (x, y) => { const r = Math.hypot(x, 0); return mix(0.5, 1, smooth(y / 0.055)) })
  const rings = many(puck, wet(new T.MeshPhysicalMaterial({ ...glossy, vertexColors: true })), posts.reduce((n, p) => n + p.own.length, 0))
  const lifebuoy = shade(new T.TorusGeometry(0.3, 0.083, 9, 28).rotateX(Math.PI / 2), (x, y, z) => { const a = ((Math.atan2(z, x) / Math.PI * 180 + 405) % 90); return a < 34 ? [1, 0.145, 0.006] : [0.98, 0.965, 0.92] })
  const buoys = many(lifebuoy, wet(new T.MeshPhysicalMaterial({ roughness: 0.62, clearcoat: 0.12, clearcoatRoughness: 0.5, vertexColors: true })), posts.filter(p => p.exit).length)
  let n = 0; for (const p of posts) { p.ring = n; for (const l of p.own) rings.setColorAt(n++, tint.set(colours[l])); tint.set(colours[p.own.at(-1)]); hue.value[p.i].set(tint.r, tint.g, tint.b, 0) }

  // Pointing: one invisible box round each post.
  const hits = many(new T.BoxGeometry(pitch * 0.98, 1, pitch * 0.98).translate(0, -0.5, 0), new T.MeshBasicMaterial({ visible: false }), count)
  hits.castShadow = hits.receiveShadow = false; hits.userData.action = { post: true }

  // The flag of the machine stands on your own strategy.
  const flag = new T.Group(), cloth = new T.PlaneGeometry(0.62, 0.36, 14, 2).translate(0.31, 0, 0), flat = cloth.attributes.position.array.slice()
  const pole = new T.Mesh(new T.CylinderGeometry(0.022, 0.026, 0.74, 12).translate(0, 0.37, 0), metal(colours.brass)), knob = new T.Mesh(new T.SphereGeometry(0.05, 16, 12).translate(0, 0.76, 0), metal(colours.brass))
  const sail = new T.Mesh(cloth, enamel(colours.orange, { side: T.DoubleSide, roughness: 0.5, clearcoat: 0.3 })); sail.position.y = 0.53
  flag.add(shadows(pole), shadows(knob), shadows(sail, true, false)); group.add(flag)

  // ---- drops, bubbles and waves: what a post does to the water
  const rand = random(5), drops = Array.from({ length: 260 }, () => ({ on: false })); let nextDrop = 0
  const spray = many(new T.SphereGeometry(1, 10, 8), new T.MeshPhysicalMaterial({ color: '#c9f1ff', roughness: 0.03, clearcoat: 1, transparent: true, opacity: 0.88 }), drops.length)
  spray.castShadow = spray.receiveShadow = false; spray.renderOrder = 4; spray.count = 0
  const drop = (x, y, z, vx, vy, vz, size) => Object.assign(drops[nextDrop++ % drops.length], { on: true, x, y, z, vx, vy, vz, size })
  const fizz = Array.from({ length: 90 }, (_, i) => ({ y: 99, wait: i * 0.13, x: 0, z: 0, size: 0, kind: 0 })); let nextFizz = 60
  const bubbles = many(new T.SphereGeometry(1, 10, 8), new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: shared,
    vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
    fragmentShader: 'varying vec3 n,v;uniform float dim;void main(){float e=1.-abs(dot(normalize(n),v)),s=smoothstep(.86,.93,dot(normalize(n),normalize(vec3(-.5,.6,.65))));gl_FragColor=vec4(mix(vec3(.5,.9,1.),vec3(1.),s)*(.5+dim*.6),clamp(.1+pow(e,1.6)*.75+s,0.,1.));}'
  }), fizz.length)
  bubbles.castShadow = bubbles.receiveShadow = false; bubbles.visible = false; bubbles.userData.wetOnly = true
  function splash(p, speed) {
    sound('splash', { hard: Math.min(1, Math.abs(speed) / 3) })
    const power = clamp(Math.abs(speed) / 2.6, 0.35, 1), down = speed < 0
    waves.push(p.x, p.z, 0.62, (down ? -0.05 : 0.042) * power, 0.75 * power)
    for (let i = 0, k = Math.round((down ? 18 : 12) * power); i < k; i++) {
      const a = (i + rand() * 0.8) / k * Math.PI * 2, out = 0.35 + rand() * 0.8
      drop(p.x + Math.cos(a) * 0.36, level + 0.02, p.z + Math.sin(a) * 0.36, Math.cos(a) * out, (2.3 + rand() * 2.6) * (0.45 + power * 0.55), Math.sin(a) * out, 0.036 + rand() ** 2 * 0.07)
    }
    if (down) for (let i = 0; i < 6; i++) { const a = rand() * 6.3; Object.assign(fizz[60 + nextFizz++ % 30], { x: p.x + Math.cos(a) * 0.3, z: p.z + Math.sin(a) * 0.3, y: level - 0.5 - rand() * 0.7, size: 0.02 + rand() * 0.035, wait: 0 }) } else p.drip = 1.1
  }

  // ---- the water
  const surface = new T.ShaderMaterial({
    transparent: true, side: T.DoubleSide, uniforms: { ...shared, stand, hue, bark },
    vertexShader: `varying vec3 at;${wavesGLSL}void main(){vec3 p=position;p.y+=wave(p.xz);at=p;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying vec3 at;uniform vec3 sky,top;uniform float dim;uniform vec4 stand[${count}],hue[${count}];uniform vec3 bark[${count}];${wavesGLSL}${bodyGLSL}${gapGLSL}${beneathGLSL}
void main(){vec2 p=at.xz,s=slopes(p)*1.15;float foam=cell(p).a,line=0.,near=0.;
for(int i=0;i<${count};i++){vec4 t=stand[i];if(t.z<=0.)continue;vec2 e=p-t.xy;float l=length(e)+.001;if(l>1.2)continue;float x=max(l-t.z,0.);s-=e/l*exp(-x*13.)*1.1;line=max(line,(1.-smoothstep(.014,.045,x))*smoothstep(-.07,-.02,l-t.z));near=max(near,exp(-x*5.));}
float w=-gap(p),h=.02;vec2 g=vec2(gap(p+vec2(h,0.))-gap(p-vec2(h,0.)),gap(p+vec2(0.,h))-gap(p-vec2(0.,h)))/(2.*h);s+=g*exp(-max(w,0.)*12.)*.8;
vec3 n=normalize(vec3(-s.x,1.,-s.y)),v=normalize(cameraPosition-at),r=reflect(-v,n);r.y=abs(r.y);
float f=clamp(.05+.95*pow(1.-clamp(dot(v,n),0.,1.),4.2),0.,.93);
// what lies below, bent
vec3 t=refract(-v,n,.75);vec4 c=look(at+t*.75);vec3 low=mix(blue(.25),c.rgb,c.a);low=mix(low,water*1.05,.3);
// what hangs above: the pale room, a big soft lamp, and the posts
float u=r.x/max(-r.z,.15),y=r.y/max(-r.z,.15);
vec3 air=mix(sky,top,smoothstep(.02,.4,y));
float lamp=smoothstep(-1.7,-1.1,u)*smoothstep(.3,-.2,u)*smoothstep(.12,.26,y)*smoothstep(.75,.5,y)+smoothstep(.35,.6,u)*smoothstep(1.1,.8,u)*smoothstep(.14,.28,y)*.6;
air+=top*lamp*1.1*dim;
float best=9.;for(int i=0;i<${count};i++){vec4 q=stand[i];if(q.w<=0.)continue;vec2 o=p-q.xy;float a=dot(r.xz,r.xz),b=dot(o,r.xz),k=b*b-a*(dot(o,o)-.095);if(k<0.||b>0.)continue;float z=(-b-sqrt(k))/a,up=r.y*z;if(z<0.||z>best||up>q.w)continue;best=z;float seen=smoothstep(0.,.03,k)*smoothstep(0.,.07,q.w-up);
vec2 m=(o+r.xz*z)/.31;float lit=(.42+.5*clamp(dot(m,vec2(-.62,.78)),-.5,1.))*(.35+dim*.65);air=mix(air,mix(bark[i],hue[i].rgb*1.1,smoothstep(-.02,.02,up-hue[i].w))*lit+top*.04,seen);}
vec3 col=mix(low,air,f);
vec3 sun=normalize(vec3(-.5,.66,.56));float spark=smoothstep(.93,.985,dot(r,sun))+pow(clamp(dot(r,normalize(vec3(-.35,.5,-.8))),0.,1.),60.)*.9;
col+=top*spark*.8*dim;col*=1.-near*.16;
float edge=1.-smoothstep(.0,.05,w);
col=mix(col,top*(.35+.65*dim),clamp(foam*.75*(.6+.4*sin(p.x*31.+sin(p.y*27.))*sin(p.y*29.+p.x*7.))+line*.8+edge*.55,0.,.95));
gl_FragColor=vec4(col,1.);
${finish}
}`
  })
  /** The water behind the front glass. It shows the picture of what is under water, moved sideways as thick glass does. Heights are never moved. */
  const front = new T.ShaderMaterial({
    transparent: true, uniforms: shared,
    vertexShader: `varying vec3 at,n;${wavesGLSL}void main(){vec3 p=position;if(normal.y>.5)p.y=level+wave(p.xz)+.05;at=p;n=vec3(normal.x,0.,normal.z);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying vec3 at,n;uniform vec3 sky,top;uniform vec2 bend;uniform float dim;${wavesGLSL}${bodyGLSL}${beneathGLSL}
void main(){vec2 s=slopes(at.xz);float d=level+wave(at.xz)-at.y;vec3 m=normalize(n),v=normalize(at-cameraPosition),t=refract(v,m,.7);
float face=max(-dot(v,m),.16);vec3 a=at+v*(1.25/face),q=at+t*(1.25/max(-dot(t,m),.3));q.y=a.y;q.xz+=bend;
q.x+=s.x*.3*exp(-d*1.1)+.006*sin(at.y*2.6-time*1.1+at.x*1.7);
float lens=smoothstep(.13,.02,d);q.y-=lens*.34;q.x+=lens*.05;
vec4 c=look(q);vec3 own=blue(d);vec3 col=mix(own,c.rgb,c.a);
col=mix(col,own,.07);col+=water*.16*exp(-max(d,0.)*2.2);
float rimed=pow(1.-face,2.2);col=mix(col,mix(sky,top,.35)*(.3+.7*dim),rimed*.6);
col*=1.-.42*smoothstep(.06,.1,d)*smoothstep(.22,.11,d);
col=mix(col,top*(.4+.6*dim),smoothstep(-.012,.004,d)*smoothstep(.07,.05,d)*.96);
float film=smoothstep(.0,-.012,d);col=mix(col,mix(sky,top,.6)*(.35+.65*dim),film);
gl_FragColor=vec4(col,mix(1.,.38,film));
${finish}
}`
  })
  /** The far walls of the water, only seen through the water: this gives it a body, with shafts of light in it. */
  const rearWater = new T.ShaderMaterial({
    side: T.BackSide, uniforms: shared,
    vertexShader: `varying vec3 at,n;${wavesGLSL}void main(){vec3 p=position;if(normal.y>.5)p.y=level+wave(p.xz);at=p;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying vec3 at,n;uniform float dim;${wavesGLSL}${bodyGLSL}
void main(){float d=level-at.y,u=at.x-d*.62;float ray=pow(.5+.5*sin(u*1.9+time*.21)*sin(u*.83-time*.14+1.),2.)*.8+.35*pow(.5+.5*sin(u*4.3-time*.3),3.);
vec3 c=blue(d*1.05);c+=water*ray*exp(-d*.42)*.55*dim;c+=water*.2*exp(-(at.y-${floor.toFixed(2)})*1.5);c*=1.-.25*abs(n.x);gl_FragColor=vec4(c,1.);}`
  })
  const pane = (side, power) => new T.ShaderMaterial({
    transparent: true, depthWrite: false, ...side && { side }, uniforms: { power: { value: power }, dim: shared.dim, span: { value: new T.Vector4(-wide / 2, wide / 2, floor, rim) } },
    vertexShader: 'varying vec3 at,n;void main(){at=position;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 at,n;uniform float power,dim;uniform vec4 span;
float bar(float x,float a,float b,float e){return smoothstep(a-e,a+e,x)*smoothstep(b+e,b-e,x);}
void main(){vec3 v=normalize(cameraPosition-at),m=normalize(n);float d=abs(dot(m,v)),turn=min(abs(m.x),abs(m.z)),a=atan(m.x,m.z);
float edge=pow(1.-d,2.5)*.5+smoothstep(.05,.4,turn)*.12+bar(a,-.78,-.5,.05)*.75+bar(a,.62,.72,.04)*.5;
float shine=0.;if(m.z>.995){float x=at.x-cameraPosition.x*.75+(at.y-span.z)*.09,y=(at.y-span.z)/(span.w-span.z),fade=smoothstep(.05,.95,y)*bar(y,.1,.96,.012);
float mid=-min(span.y,4.6);shine=(bar(x,mid+.75,mid+1.95,.02)*.26+bar(x,mid+2.12,mid+2.34,.015)*.2)*fade;}
gl_FragColor=vec4(vec3(1.),clamp((edge+shine+.025)*power*(.4+.6*dim),0.,1.));}`
  })
  const glass = pane(undefined, 1), rear = pane(T.BackSide, 0.6)

  // ---- the tank
  const materials = { cream: enamel(colours.cream), brass: metal('#f4bd55', { roughness: 0.22, metalness: 0.95 }), ink: enamel('#1a2c49', { roughness: 0.38 }), tray: wet(new T.MeshStandardMaterial({ color: '#8fd3ea', roughness: 0.75 }), true) }
  const loop = outline(wide, deepness, corner), put = (geometry, material, cast = true, order = 0) => { const m = new T.Mesh(geometry, material); m.castShadow = cast; m.receiveShadow = cast; m.renderOrder = order; group.add(m); return m }
  put(sweep(loop, slab(0.2, 0.13, 0.37, 0.09)), materials.ink)
  { // a little awning runs round the foot, as on the towers next door
    const w = wide + 0.44, d = deepness + 0.44, r = corner + 0.22, straight = [w - 2 * r, d - 2 * r], arc = Math.PI / 2 * r, all = 2 * (straight[0] + straight[1]) + 4 * arc, flaps = Math.round(all / 0.4 / 2) * 2, half = all / flaps / 2
    const cut = new T.Shape(); cut.moveTo(-half, 0); cut.lineTo(-half, -0.1); cut.absellipse(0, -0.1, half, 0.15, Math.PI, 0, false); cut.lineTo(half, 0); cut.closePath()
    const cloth = new T.ExtrudeGeometry(cut, { depth: 0.02, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.014, bevelSegments: 1, curveSegments: 6 })
    const awning = many(cloth, new T.MeshPhysicalMaterial({ roughness: 0.4, clearcoat: 0.7, clearcoatRoughness: 0.2 }), flaps); awning.castShadow = false
    for (let i = 0; i < flaps; i++) {
      let t = (i + 0.5) / flaps * all, x, z, a // walk round the outline: front, right, back, left
      for (let s = 0; ; s = (s + 1) % 4) {
        const long = straight[s % 2], turn = s * Math.PI / 2, [u, v] = s % 2 ? [d / 2, w / 2] : [w / 2, d / 2]; let px, pz, extra = 0
        if (t < long) { px = -u + r + t; pz = v } else if ((t -= long) < arc) { extra = t / r; px = u - r + Math.sin(extra) * r; pz = v - r + Math.cos(extra) * r } else { t -= arc; continue }
        x = px * Math.cos(turn) + pz * Math.sin(turn); z = pz * Math.cos(turn) - px * Math.sin(turn); a = turn + extra; break
      }
      dummy.position.set(x, 0.37, z); dummy.rotation.set(0, a, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); awning.setMatrixAt(i, dummy.matrix); awning.setColorAt(i, tint.set(i % 2 ? colours.cream : colours.orange))
    }
    dummy.rotation.set(0, 0, 0)
  }
  put(sweep(loop, bead(0.19, 0.37, 0.026), { closed: true }), materials.brass)
  put(sweep(loop, slab(0.22, 0.36, floor + 0.12, 0.1)), materials.cream)
  const tray = put(sweep(loop, [[-0.02, floor + 0.12], [-0.02, floor + 0.03], [-0.05, floor]], { cap: true }), materials.tray); tray.castShadow = false; tray.visible = false; tray.userData.wetOnly = true
  put(sweep(loop, bead(0.03, rim, 0.055, 12), { closed: true }), materials.brass, false)
  const leg = lathe([[0, 0], [0.2, 0], [0.27, 0.03], [0.29, 0.08], [0.27, 0.16], [0.2, 0.2]], 28), legs = [wide / 2 - 0.4, deepness / 2 - 0.35]
  for (const x of [-1, 1]) for (const z of [-1, 1]) put(leg, materials.ink).position.set(x * legs[0], 0, z * legs[1])
  const wall = [[0.05, floor + 0.1], [0.05, rim]]
  put(sweep(loop, wall), rear, false, 1)
  const box = sweep(loop, [[0.02, floor + 0.02], [0.02, level - 0.4], [0.02, level]]); { const q = box.attributes.normal; for (let i = 0; i < q.count; i++) q.setY(i, i >= loop.length * 2 ? 1 : 0) }
  const far = put(box, rearWater, false); far.visible = false; far.userData.wetOnly = true
  { // the surface: rings of the outline, close together near the glass and wide in the middle
    const steps = 26, p = [], index = []
    for (let k = 0; k <= steps; k++) for (const [x, z, nx, nz] of loop) p.push((x + nx * 0.02) * k / steps, level, (z + nz * 0.02) * k / steps)
    for (let k = 0; k < steps; k++) for (let i = 0; i < loop.length; i++) { const a = k * loop.length + i, b = k * loop.length + (i + 1) % loop.length; index.push(a, b, a + loop.length, b, b + loop.length, a + loop.length) }
    const top = put(build(p, p.map((_, i) => i % 3 === 1 ? 1 : 0), index), surface, false, 2); top.frustumCulled = false
    beneath(top, shared, () => [stem, foot, collar, rings, buoys, tray, far, bubbles, float], () => { // only the band with water in it
      const up = screen(0, level + 0.32, -deepness / 2)[1] - 12, down = screen(0, floor - 0.05, deepness / 2)[1] + 12
      return [up, Math.min(down, up + 1200)]
    })
    surface.uniforms.beneath = front.uniforms.beneath = shared.beneath
  }
  put(box, front, false, 3); put(sweep(loop, wall), glass, false, 5)
  const pond = spill({ wide: wide + 0.4, deep: deepness + 0.4, corner: 0.6, low: floor + 0.12, level, feet: legs, uniforms: { time: shared.time, level: shared.level } }); group.add(pond)

  // ---- the scale: points a year, 0 is the water level. A line runs from the chosen post to it, dead level.
  const plate = sign(200, 1024, (c, w, h, from, to) => {
    c.fillStyle = '#1a2c49'; c.fillRect(0, 0, w, h); c.textAlign = 'right'; c.textBaseline = 'middle'
    for (let v = Math.ceil(from * 2) / 2; v <= to; v += 0.5) {
      const y = h * (1 - (v - from) / (to - from)), whole = Number.isInteger(v)
      if (y < 40 || y > h - 30) continue
      c.fillStyle = v ? '#fdfbf5' : colours.orange; c.fillRect(w - (whole ? 58 : 38), y - (v ? 3 : 6), whole ? 58 : 38, v ? 6 : 12)
      if (whole) { c.font = `600 ${v ? 62 : 70}px Outfit, sans-serif`; c.fillText(v > 0 ? `+${v}` : String(v).replace('-', '−'), w - 74, y + 4) }
    }
  })
  const rulerX = -wide / 2 - 0.78, rulerZ = 0.3, tall = level + high + 0.3 - floor, scale = new T.Group()
  const column = new T.Mesh(new T.RoundedBoxGeometry(0.68, floor + tall + 0.1, 0.24, 4, 0.1), materials.cream); column.position.y = (floor + tall + 0.1) / 2 + 0.06
  const face = new T.Mesh(new T.PlaneGeometry(0.52, tall), new T.MeshBasicMaterial({ map: plate.texture, toneMapped: false })); face.position.set(0, floor + tall / 2, 0.122)
  const block = new T.Mesh(new T.RoundedBoxGeometry(0.92, 0.3, 0.62, 4, 0.1), materials.ink); block.position.y = 0.15
  plate.paint((floor - level) / unit, (floor + tall - level) / unit); scale.add(shadows(column), face, shadows(block)); scale.position.set(rulerX, 0, rulerZ); group.add(scale)
  const ray = new T.MeshBasicMaterial({ color: '#ffffff', depthTest: false, depthWrite: false, transparent: true, toneMapped: false }), unitBox = new T.BoxGeometry(1, 1, 1)
  const across = new T.Mesh(unitBox, ray), along = new T.Mesh(unitBox, ray), dot = new T.Mesh(new T.SphereGeometry(0.06, 14, 10), ray); for (const m of [across, along, dot]) { m.renderOrder = 7; group.add(m) }
  const value = sign(300, 150, (c, w, h, text) => {
    c.fillStyle = '#ffffff'; c.beginPath(); c.roundRect(4, 8, w - 50, h - 16, 40); c.fill(); c.beginPath(); c.moveTo(w - 62, 38); c.lineTo(w - 6, h / 2); c.lineTo(w - 62, h - 38); c.fill()
    c.fillStyle = colours.ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '600 88px Outfit, sans-serif'; c.fillText(text, (w - 42) / 2, h * 0.54)
  })
  const reading = new T.Mesh(new T.PlaneGeometry(0.88, 0.44), new T.MeshBasicMaterial({ map: value.texture, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })); reading.renderOrder = 8; group.add(reading)

  // ---- a buoy that floats at the water level and says what the level is
  const buoy = new T.Group(), text = sign(860, 200, (c, w, h) => { c.fillStyle = '#1a2c49'; c.fillRect(0, 0, w, h); c.fillStyle = '#fdfbf5'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '600 142px Outfit, sans-serif'; c.fillText('The market', w / 2, h * 0.54) }); text.paint()
  const hull = shade(lathe([[0, -0.24], [0.13, -0.22], [0.2, -0.13], [0.225, 0], [0.21, 0.08], [0.15, 0.14], [0.09, 0.25], [0.05, 0.4], [0, 0.42]], 28), (x, y) => y > 0.02 && y < 0.17 ? [0.98, 0.965, 0.92] : [1, 0.145, 0.006])
  const board = new T.Mesh(new T.RoundedBoxGeometry(1.76, 0.48, 0.1, 4, 0.045), materials.brass), print = new T.Mesh(new T.PlaneGeometry(1.64, 0.381), new T.MeshBasicMaterial({ map: text.texture, toneMapped: false })), mast = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 1.2, 12), materials.brass)
  const float = new T.Mesh(hull, wet(new T.MeshPhysicalMaterial({ ...satin, vertexColors: true }))); mast.position.y = 0.9; board.position.y = 1.56; print.position.set(0, 1.56, 0.052)
  buoy.add(shadows(float), shadows(mast, false), shadows(board, false), print); group.add(buoy)
  const drift = { x: [wide / 2 - 1.35, 0], tilt: [0, 0], nod: [0, 0] }, buoyZ = 1.28

  // ---- the valve beside the tank: turn it to the right and trading gets cheaper
  const steps = Object.keys(costNames), notch = 1.02, turnOf = costs => (steps.indexOf(costs) - 1) * notch
  const valve = new T.Group(), wheel = new T.Group(), valveY = 2.36, valveX = wide / 2 + 1.84, valveZ = 0.75, grown = 1.24; valve.scale.setScalar(grown); valve.position.set(valveX, 0, valveZ); group.add(valve)
  const dial = sign(880, 1000, (c, w, h, now) => {
    c.fillStyle = '#1a2c49'; c.fillRect(0, 0, w, h); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fdfbf5'; c.font = '600 108px Outfit, sans-serif'; c.fillText('Trading costs', w / 2, 92)
    const cx = w / 2, cy = h * 0.61
    for (let i = 0; i <= 16; i++) { const a = -notch + i / 16 * notch * 2, big = i % 8 === 0; c.save(); c.translate(cx, cy); c.rotate(a); c.fillStyle = big && i / 8 === steps.indexOf(now) ? colours.orange : big ? '#fdfbf5' : '#6d85a8'; c.fillRect(big ? -8 : -3, -318, big ? 16 : 6, big ? 42 : 24); c.restore() }
    for (const [i, words] of [[0, ['Real']], [1, ['0.25%']], [2, ['0.1%']]]) { c.fillStyle = steps[i] === now ? '#ff9a57' : '#c9d6e8'; c.font = `600 ${steps[i] === now ? 104 : 88}px Outfit, sans-serif`; c.fillText(words[0], [124, cx, w - 124][i], [322, 226, 322][i]) }
  })
  {
    // Parts of one colour become one mesh each: the stand and the wheel cost a handful of draw calls together.
    const lots = new Map(), add = (geometry, material, x = 0, y = 0, z = 0, parent = valve) => { const m = new T.Object3D(); m.position.set(x, y, z); const key = `${parent.uuid}${material.uuid}`; if (!lots.has(key)) lots.set(key, { parent, material, parts: [] }); lots.get(key).parts.push([geometry, m]); return m }
    const pipe = (points, r) => add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)), false, 'catmullrom', 0.2), 40, r, 18), materials.brass)
    add(new T.RoundedBoxGeometry(2.36, 2.66, 0.2, 5, 0.1), materials.cream, 0, valveY + 0.13, -0.16); add(new T.RoundedBoxGeometry(2.2, 2.5, 0.1, 4, 0.05), materials.brass, 0, valveY + 0.13, -0.09)
    const face = new T.Mesh(new T.PlaneGeometry(2.09, 2.375), new T.MeshBasicMaterial({ map: dial.texture, toneMapped: false })); face.position.set(0, valveY + 0.13, -0.035); valve.add(face)
    for (const x of [-0.98, 0.98]) for (const y of [-1.12, 1.12]) add(new T.SphereGeometry(0.045, 14, 8).scale(1, 1, 0.5), materials.brass, x, valveY + 0.13 + y, -0.03)
    // It stands on a pipe that comes out of the tank.
    pipe([[-1.5, 0.86, -0.3], [-0.9, 0.86, -0.3], [-0.24, 0.86, -0.3], [0, 1.02, -0.3], [0, 1.4, -0.3]], 0.13); add(lathe([[0.13, 0], [0.24, 0], [0.24, 0.1], [0.13, 0.1]], 28), materials.brass, 0, 1.0, -0.3)
    add(new T.CylinderGeometry(0.1, 0.1, 0.8, 20), materials.brass, 0, 0.45, -0.3); add(lathe([[0, 0], [0.62, 0], [0.66, 0.04], [0.66, 0.12], [0.6, 0.17], [0.2, 0.2], [0.14, 0.3], [0, 0.3]], 44), materials.ink, 0, 0, -0.3)
    // the wheel
    wheel.position.set(0, valveY - 0.14, 0.2); valve.add(wheel)
    const red = enamel(colours.orange, { roughness: 0.24 }); add(new T.TorusGeometry(0.6, 0.095, 20, 64), red, 0, 0, 0, wheel)
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, spoke = add(new T.CapsuleGeometry(0.052, 0.44, 6, 14), red, Math.sin(a) * 0.32, Math.cos(a) * 0.32, 0, wheel); spoke.rotation.z = -a; const grip = add(new T.SphereGeometry(0.125, 20, 14), i ? red : materials.cream, Math.sin(a) * 0.6, Math.cos(a) * 0.6, 0.02, wheel); grip.scale.setScalar(i ? 0.95 : 1.25) }
    add(lathe([[0, 0.2], [0.09, 0.19], [0.17, 0.13], [0.2, 0.04], [0.2, -0.08], [0, -0.08]], 32).rotateX(Math.PI / 2), materials.brass, 0, 0, 0, wheel); add(new T.CylinderGeometry(0.075, 0.075, 0.3, 18).rotateX(Math.PI / 2), materials.brass, 0, valveY - 0.14, 0.05)
    for (const { parent, material, parts } of lots.values()) {
      const at = [], normal = []
      for (const [geometry, m] of parts) { m.updateMatrix(); const g = (geometry.index ? geometry.toNonIndexed() : geometry).applyMatrix4(m.matrix); for (const v of g.attributes.position.array) at.push(v); for (const v of g.attributes.normal.array) normal.push(v) }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3)); parent.add(shadows(new T.Mesh(g, material)))
    }
  }
  const grip = new T.Mesh(new T.BoxGeometry(2.36, 2.66, 0.3), new T.MeshBasicMaterial({ visible: false })); grip.position.set(0, valveY + 0.13, 0.12); grip.userData.action = { valve: true, drag: true }; valve.add(grip)
  const twist = { at: [0, 0], held: null, over: 0, size: 1 }, clock = p => Math.atan2(p.x - valveX, p.y - wheel.position.y * grown), rim2 = new T.Plane(new T.Vector3(0, 0, 1), -(valveZ + 0.2 * grown))

  const lamp = new T.PointLight('#ffe8c8', 0, 0, 1.6); lamp.position.set(-2.5, level + 3.4, 4.2); group.add(lamp)

  // ---- the view: the whole tank where there is room, else a part of it that slides with the finger
  const full = level + high + 0.72, tilt = 0.15, view = { look: [0, full * 0.49, 0], tall: full + deepness * 0.12, wide: 1, yaw: 0, pitch: tilt, swing: 0.35, fov: 15 }
  const glide = { on: false, at: 0, speed: 0, goal: 0, held: false, low: 0, high: 0, half: 9 }
  function frame(area) {
    const all = wide + 5.2, slides = area.width / (wide + 2.7) < 50; glide.half = area.width / (area.height / view.tall) / 2
    if (glide.on !== slides) { glide.on = slides; on.slides?.(slides) }
    view.wide = slides ? 1 : all; view.pitch = slides ? 0.2 : tilt
    if (slides) { glide.low = Math.min(0, -wide / 2 - 1.35 + glide.half); glide.high = Math.max(0, wide / 2 + 0.45 - glide.half) } else view.look[0] = 0.86
    valve.visible = !slides
  }

  // ---- state
  let state, seen = false, lit = null, busy = 0, told = ''
  /** Sorts each half by lead: the leaders on the left, and in the back rows, so that they hide nobody. */
  function arrange(jump) {
    for (const exit of [false, true]) posts.filter(p => p.exit === exit).sort((a, b) => b.s.costs[state.costs].lead - a.s.costs[state.costs].lead).forEach((p, k) => {
      const x = (k - (columns - 1) / 2 + (exit ? 0.25 : -0.25)) * pitch, z = lanes[exit ? 1 : 0]
      p.lane = x < p.x - 0.01 ? -0.48 : x > p.x + 0.01 ? 0.48 : 0; p.order = (exit ? 0.5 : 0) + k
      p.from = [p.x, p.z]; p.to = [x, z]; p.move = jump ? 1 : 0
      if (jump) { p.x = x; p.z = z }
    })
  }
  const lead = p => level + p.s.costs[state.costs].lead * unit
  const under = p => p.y[0] - p.own.length * ringTall
  const paintPosts = dt => {
    for (const p of posts) {
      const goal = tint.copy(paint[p.s.costs[state.costs].verdict]); if (!seen) goal.copy(paint.luck)
      if (lit === p.id && p.s.costs[state.costs].verdict === 'behind') goal.lerp(glow, 0.55)
      p.tone.lerp(goal, 1 - Math.exp(-9 * dt)); stem.setColorAt(p.i, p.tone); foot.setColorAt(p.i, p.tone); bark.value[p.i].copy(p.tone)
    }
    stem.instanceColor.needsUpdate = foot.instanceColor.needsUpdate = true
  }
  const spot = new T.Vector3()
  const screen = (x, y, z) => { spot.set(x, y, z).project(api.camera); const w = document.documentElement.clientWidth, h = document.getElementById('world').clientHeight; return [(spot.x + 1) / 2 * w, (1 - spot.y) / 2 * h] }

  const mine = () => byId.get(state.mix + (state.exit ? '-x' : ''))
  /** Water moves what stands in it to one side. Labels and lines follow. */
  const seenX = p => p.x - (p.y[0] < level - 0.06 ? bend.x : 0)
  const catcher = new T.Raycaster(), finger = new T.Vector2(), plane = new T.Plane(new T.Vector3(0, 1, 0), -level), hit = new T.Vector3(); let last = null

  const api = {
    group, view, get hot() { return glide.on ? [hits] : [hits, grip] },
    night(dark) {
      const mood = dark ? night : day
      for (const k of ['water', 'deep', 'sky', 'top']) shared[k].value.set(mood[k])
      shared.dim.value = dark ? 0.5 : 1; paint.behind.set(mood.behind); lamp.intensity = dark ? 42 : 0; lamp.visible = dark; materials.tray.color.set(dark ? '#4b86ad' : '#8fd3ea'); spray.material.color.set(dark ? '#6fb4da' : '#c9f1ff')
      pond.material.uniforms.power.value = dark ? 0.55 : 1; pond.material.uniforms.beam.value.set(dark ? '#2f9bd0' : '#8ff0ff'); pond.material.uniforms.ink.value.set(dark ? '#020a14' : '#0a3558')
      if (api.sun) { api.sun.position.set(-8.5, view.look[1] + 9, 4.2); api.sun.intensity = dark ? 1.1 : 3.1; api.rim.intensity = dark ? 1.3 : 1.9; api.rim.color.set('#d5edff'); api.sun.color.set('#ffe6c0'); api.ground.material.opacity = dark ? 0.55 : 0.4 }
    },
    set(next) {
      const change = state && next.costs !== state.costs; state = { ...next }; dial.paint(state.costs); if (!twist.held && calm) twist.at = [turnOf(state.costs), 0]
      if (change) { arrange(false); for (const p of posts) p.wait = seen ? 0.05 + p.order * 0.035 : 0; busy = 5; if (seen && !calm) waves.slosh(0.012) }
      if (seen) glide.goal = mine().to[0]
    },
    point(id) { lit = id ?? null }, hop(id) { const p = byId.get(id); if (p) { p.hop = 0; busy = 1.5 } },
    /** Turning the wheel by hand: it clicks into three places. */
    drag(phase, hit, { onPlane, tap }) {
      const p = onPlane(rim2); if (!p) return
      if (phase === 'start') twist.held = { last: clock(p), at: twist.at[0] }
      const h = twist.held; if (!h) return
      const a = clock(p); h.at += Math.atan2(Math.sin(a - h.last), Math.cos(a - h.last)); h.last = a
      if (phase === 'end') { twist.held = null; if (tap) on.cost(steps[(steps.indexOf(state.costs) + 1) % steps.length]); return }
      const near = steps[clamp(Math.round(h.at / notch) + 1, 0, 2)]; if (near !== state.costs) { sound('tap'); on.cost(near) }
    },
    over(hit) { twist.over = hit?.action.valve ? 1 : 0; on.over(hit?.instance === undefined ? null : posts[hit.instance].id) },
    press(hit) { if (hit.instance !== undefined) { const p = posts[hit.instance]; if (!calm) { waves.push(p.x, p.z, 0.6, -0.03, 0.3); busy = Math.max(busy, 2) } on.press(p.id) } },
    /** The top of a post on the screen, for the label. */
    where(id) { const p = byId.get(id); return screen(seenX(p), p.y[0] + (id === state.mix + (state.exit ? '-x' : '') ? 0.8 : 0.02), p.z) },
    /** Clear air over the posts of the right half, for the hint. */
    air() { if (!glide.on) return screen(valveX, (valveY + 1.52) * grown, valveZ); const p = posts.filter(p => !p.exit).reduce((a, b) => Math.abs(b.to[0] - 1.8) < Math.abs(a.to[0] - 1.8) ? b : a); return screen(p.to[0], Math.max(level + 0.3, p.y[0] + 0.14), p.z) },
    // ---- a finger that slides: the tank moves, and the post in the middle is chosen
    get glide() { return glide },
    hold() { glide.held = true; glide.from = glide.at; glide.speed = 0 },
    slide(dx) {
      const goal = clamp(glide.from - dx / (stage.clientHeight / view.tall), -wide / 2 + 0.6, wide / 2 - 0.6); glide.speed = goal - glide.at; glide.at = glide.goal = goal
      return this.middle()
    },
    middle: () => posts.reduce((a, b) => Math.abs(b.to[0] - glide.goal) < Math.abs(a.to[0] - glide.goal) ? b : a).id,
    free() { glide.held = false; glide.goal = clamp(glide.at + glide.speed * 7, -wide / 2 + 0.6, wide / 2 - 0.6); const id = this.middle(); glide.goal = byId.get(id).to[0]; return id },
    turn(id) { const p = byId.get(id); if (p) glide.goal = p.to[0] },
    /** For the small map: where each post is and which part of the tank is in view. */
    map: () => ({ posts: posts.map(p => [p.id, p.to[0] / wide + 0.5, p.s.costs[state.costs].lead, p.s.costs[state.costs].verdict]), from: (view.look[0] - glide.half) / wide + 0.5, to: (view.look[0] + glide.half) / wide + 0.5 }),
    /** The pointer draws rings on the water. */
    stir(x, y) {
      if (!api.camera || calm) return
      finger.set(x / document.documentElement.clientWidth * 2 - 1, 1 - y / document.getElementById('world').clientHeight * 2); catcher.setFromCamera(finger, api.camera)
      if (!catcher.ray.intersectPlane(plane, hit) || Math.abs(hit.x) > wide / 2 || Math.abs(hit.z) > deepness / 2 + 0.3) { last = null; return }
      if (last) waves.push(hit.x, hit.z, 0.34, -clamp(Math.hypot(hit.x - last[0], hit.z - last[1]) * 0.05, 0, 0.014)); last = [hit.x, hit.z]
    },
    update(dt, time, { still, height, real = dt }) {
      const area = stage.getBoundingClientRect(); calm = still; frame(area)
      shared.time.value = time
      if (!seen && (still || area.top < height * 0.6 && area.bottom > height * 0.4)) { seen = true; busy = 5; for (const p of posts) p.wait = still ? 0 : 0.15 + p.order * 0.06; glide.goal = mine().to[0]; if (still) glide.at = glide.goal; else glide.at = glide.high }
      busy = Math.max(0, busy - dt)
      if (glide.on) {
        if (!glide.held) glide.at = still ? glide.goal : ease(glide.at, glide.goal, 3.4, dt)
        view.look[0] = clamp(glide.at, glide.low, glide.high)
        if (api.sun) { api.sun.position.x = view.look[0] - 8.5; api.sun.target.position.x = view.look[0] }
      }

      let k = 0, b = 0
      for (const p of posts) {
        p.wait -= real; p.goal = seen ? lead(p) : level - 0.9
        const before = p.y[0], x = p.x, z = p.z
        if (still) { p.y = [p.goal, 0]; p.move = 1; [p.x, p.z] = p.to }
        else if (p.wait <= 0) {
          p.y = spring(...p.y, p.goal, dt, 46, 7.4)
          if (p.move < 1) { p.move = Math.min(1, p.move + dt / 1.1); const m = smooth(p.move); p.x = mix(p.from[0], p.to[0], m); p.z = mix(p.from[1], p.to[1], m) + Math.sin(Math.PI * m) * p.lane }
          if ((before - level) * (p.y[0] - level) < 0 && Math.abs(p.y[1]) > 0.35) splash(p, p.y[1])
          // Its wide head lifts the water or pulls it down, and a post that walks pushes a wave ahead of itself.
          const head = Math.exp(-(((p.y[0] - level - 0.05) / 0.34) ** 2)); if (Math.abs(p.y[1]) > 0.25) waves.push(p.x, p.z, 0.55, clamp(p.y[1], -5, 5) * 0.0042 * head * dt * 60)
          const dx = p.x - x, dz = p.z - z, far = Math.hypot(dx, dz); if (far > 0.004 && p.y[0] > level - 0.3) { waves.push(p.x + dx / far * 0.36, p.z + dz / far * 0.36, 0.4, Math.min(0.012, far * 0.05)); waves.push(p.x - dx / far * 0.36, p.z - dz / far * 0.36, 0.4, -Math.min(0.012, far * 0.05)) }
          if (p.drip > 0) { p.drip -= dt; if (rand() < dt * 9 * p.drip && under(p) > level + 0.1) { const a = rand() * 6.3; drop(p.x + Math.cos(a) * 0.3, under(p), p.z + Math.sin(a) * 0.3, 0, 0, 0, 0.02 + rand() * 0.02) } }
        }
        const top = p.y[0], low = under(p); p.fat = ease(p.fat, lit === p.id ? 1.13 : 1, 14, dt); p.hop += dt
        stand.value[p.i].set(p.x, p.z, top > level - 0.02 ? (low < level ? ring : body) * p.fat : 0, top - level); hue.value[p.i].w = low - level
        dummy.rotation.set(0, 0, 0); dummy.scale.set(p.fat, low - floor + 0.02, p.fat); dummy.position.set(p.x, low + 0.02, p.z); dummy.updateMatrix(); stem.setMatrixAt(p.i, dummy.matrix)
        dummy.scale.set(p.fat, 1, p.fat); dummy.position.y = floor; dummy.updateMatrix(); foot.setMatrixAt(p.i, dummy.matrix)
        dummy.position.y = low - 0.035; dummy.updateMatrix(); collar.setMatrixAt(p.i, dummy.matrix)
        if (p.exit) { dummy.position.y = low - 0.16; dummy.rotation.y = 0.35; dummy.updateMatrix(); buoys.setMatrixAt(b++, dummy.matrix) }
        p.own.forEach((_, j) => { // the first idea lies on top
          const up = p.own.length - 1 - j, t = clamp((p.hop - up * 0.07) / 0.55), leap = Math.sin(Math.PI * t)
          dummy.position.y = low + up * ringTall + leap * (0.35 + up * 0.28); dummy.rotation.set(leap * 0.25, t * Math.PI * 2, 0); dummy.updateMatrix(); rings.setMatrixAt(k++, dummy.matrix)
        })
        dummy.rotation.set(0, 0, 0); dummy.scale.set(1, top - floor + 0.1, 1); dummy.position.set(seenX(p), top + 0.1, p.z); dummy.updateMatrix(); hits.setMatrixAt(p.i, dummy.matrix)
      }
      for (const m of [stem, foot, collar, rings, buoys, hits]) m.instanceMatrix.needsUpdate = true
      hits.computeBoundingSphere(); paintPosts(still ? 9 : dt)

      const own = mine(), t = clamp(own.hop / 0.55)
      flag.position.set(own.x, own.y[0] - 0.02 + Math.sin(Math.PI * t) * 1.1, own.z)
      const p = cloth.attributes.position; for (let i = 0; i < p.count; i++) { const x = flat[i * 3], y = flat[i * 3 + 1]; p.setXYZ(i, x, y * (1 - x * 0.55), Math.sin(x * 8 - time * 4.2) * 0.07 * x * 1.6) } p.needsUpdate = true; cloth.computeVertexNormals()

      { // the wheel follows the hand, else it falls into its notch
        const h = twist.held, goal = h ? clamp(h.at, -notch * 1.12, notch * 1.12) : turnOf(state.costs); twist.at = still ? [turnOf(state.costs), 0] : h ? [ease(twist.at[0], goal, 26, dt), 0] : spring(...twist.at, goal, dt, 130, 13)
        twist.size = ease(twist.size, h ? 1.05 : twist.over ? 1.07 : 1, 14, dt); wheel.rotation.z = -twist.at[0]; wheel.scale.setScalar(twist.size)
      }

      // the level line
      const pick = byId.get(lit) ?? own, y = pick.y[0], from = seenX(pick), to = rulerX + 0.34, thick = 0.032, label = signed(pick.s.costs[state.costs].lead)
      across.position.set((from + to) / 2, y, pick.z); across.scale.set(from - to, thick, thick); along.position.set(to, y, (pick.z + rulerZ) / 2); along.scale.set(thick, thick, Math.abs(pick.z - rulerZ) + thick); dot.position.set(from, y, pick.z)
      reading.visible = !glide.on; reading.position.set(rulerX - 0.72, y, rulerZ + 0.13); if (label !== told) value.paint(told = label)

      // drops fall back and make rings of their own
      let alive = 0; dummy.rotation.set(0, 0, 0)
      for (const d of drops) {
        if (!d.on) continue
        d.vy -= 9.8 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt
        if (Math.abs(d.x) > wide / 2 - 0.08 || Math.abs(d.z) > deepness / 2 - 0.08) { d.vx *= -0.2; d.vz *= -0.2; d.x = clamp(d.x, -wide / 2 + 0.08, wide / 2 - 0.08); d.z = clamp(d.z, -deepness / 2 + 0.08, deepness / 2 - 0.08) }
        if (d.y < level) { d.on = false; waves.push(d.x, d.z, 0.17, -0.4 * d.size); continue }
        const long = 1 + Math.min(0.9, Math.abs(d.vy) * 0.16); dummy.scale.set(d.size / Math.sqrt(long), d.size * long, d.size / Math.sqrt(long)); dummy.position.set(d.x, d.y, d.z); dummy.updateMatrix(); spray.setMatrixAt(alive++, dummy.matrix)
      }
      spray.count = alive; spray.visible = alive > 0; spray.instanceMatrix.needsUpdate = true
      fizz.forEach((f, i) => { // the first 60 rise all the time, the others follow a post that dives
        f.wait -= dt; if (i < 60 && f.wait <= 0 && f.y > level) { const near = posts[Math.floor(rand() * count)], a = rand() * 6.3, r = rand() < 0.75 ? 0.3 + rand() * 0.12 : 0.9 * rand(); Object.assign(f, { x: clamp(near.x + Math.cos(a) * r, -wide / 2 + 0.2, wide / 2 - 0.2), z: clamp(near.z + Math.sin(a) * r, -1.5, 1.5), y: floor + 0.05 + (f.size ? 0 : rand() * depth), size: 0.016 + rand() ** 2 * 0.036, wait: 3 + rand() * 6 }) }
        f.y += (0.35 + f.size * 14) * dt; if (f.y > level - 0.02) f.y = 99
        dummy.scale.setScalar(f.y > level ? 0 : f.size); dummy.position.set(f.x + Math.sin(f.y * 7 + i) * 0.025, Math.min(f.y, level), f.z); dummy.updateMatrix(); bubbles.setMatrixAt(i, dummy.matrix)
      })
      bubbles.instanceMatrix.needsUpdate = true

      // the buoy keeps to the right of the picture and rides the waves
      let goal = Math.min(wide / 2 - 1.35, view.look[0] + (glide.on ? glide.half - 1.12 : 99)); const was = drift.x[0], near = seenX(pick)
      if (Math.abs(near - goal) < 1.15) goal = near - 1.3 // it makes room for the label of the chosen post
      if (still) drift.x = [goal, 0]; else { drift.x = spring(...drift.x, goal, dt, 14, 6); const [sx, sz] = waves.slope(drift.x[0], buoyZ); drift.tilt = spring(...drift.tilt, clamp(-sx * 0.9 - drift.x[1] * 0.05, -0.3, 0.3), dt, 60, 5); drift.nod = spring(...drift.nod, clamp(sz * 0.7, -0.2, 0.2), dt, 60, 5); const far = drift.x[0] - was; if (Math.abs(far) > 0.002) waves.push(drift.x[0] + Math.sign(far) * 0.25, buoyZ, 0.3, Math.min(0.02, Math.abs(far) * 0.1)) }
      buoy.position.set(drift.x[0], level + waves.height(drift.x[0], buoyZ) + Math.sin(time * 1.3) * 0.012, buoyZ); buoy.rotation.set(drift.nod[0] + Math.sin(time * 0.9) * 0.012, 0, drift.tilt[0] + Math.sin(time * 1.1) * 0.018)
      waves.move(dt)
      if (api.camera && stage.isConnected) on.follow(seen)
    },
    busy: () => busy > 0
  }
  let calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  state = { mix: 'rcp', exit: false, costs: 'real' }; api.night(matchMedia('(prefers-color-scheme: dark)').matches)
  frame(stage.getBoundingClientRect()); arrange(true); paintPosts(9)
  return api
}
