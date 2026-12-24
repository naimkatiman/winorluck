// Water with a body: a small wave simulation, a picture of everything under water that the water bends, and the light it throws on the floor.
import { T, clamp } from './kit.js'

const HALF = 1016, BYTE = 1009, RGBA = 1023 // three.js constants that the bundle does not name

// ---- waves
const bits = new Float32Array(1), raw = new Uint32Array(bits.buffer)
/** A number as a 16-bit float, which every WebGL 2 device can blend between pixels. */
const half = x => {
  bits[0] = x; const f = raw[0], sign = f >>> 16 & 0x8000, power = (f >>> 23 & 255) - 112
  return power <= 0 ? sign : power > 30 ? sign | 0x7bff : sign | power << 10 | f >>> 13 & 0x3ff
}
/** The surface as a grid of heights. Push it anywhere: rings run out, meet the glass and come back. */
export function pool(wide, deep, cell = 0.1) {
  const nx = Math.round(wide / cell), nz = Math.round(deep / cell), size = nx * nz, h = new Float32Array(size), v = new Float32Array(size), foam = new Float32Array(size), data = new Uint16Array(size * 4)
  const texture = new T.Texture({ data, width: nx, height: nz })
  Object.assign(texture, { isDataTexture: true, format: RGBA, type: HALF, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, flipY: false, unpackAlignment: 1, needsUpdate: true })
  let left = 0, calm = 0
  const column = x => (x / wide + 0.5) * nx - 0.5, row = z => (z / deep + 0.5) * nz - 0.5
  function each(x, z, r, act) {
    const cx = column(x), cz = row(z), n = r / cell
    for (let j = Math.max(0, Math.floor(cz - n)); j <= Math.min(nz - 1, Math.ceil(cz + n)); j++) for (let i = Math.max(0, Math.floor(cx - n)); i <= Math.min(nx - 1, Math.ceil(cx + n)); i++) {
      const d = ((i - cx) ** 2 + (j - cz) ** 2) / (n * n); if (d < 1) act(j * nx + i, (1 - d) ** 2)
    }
    calm = 0
  }
  function step() {
    let sum = 0
    for (let j = 0, k = 0; j < nz; j++) {
      const back = j ? -nx : 0, on = j < nz - 1 ? nx : 0
      for (let i = 0; i < nx; i++, k++) {
        const c = h[k], lap = h[i ? k - 1 : k] + h[i < nx - 1 ? k + 1 : k] + h[k + back] + h[k + on] - 4 * c
        v[k] = (v[k] + lap * 0.115 - c * 0.0022) * 0.982 // the small pull to level makes long waves settle too
      }
    }
    for (let k = 0; k < size; k++) { h[k] = Math.max(-0.22, Math.min(0.24, h[k] + v[k])); foam[k] *= 0.965; sum += h[k] }
    sum /= size; for (let k = 0; k < size; k++) h[k] -= sum // water is neither made nor lost
  }
  function send() {
    let most = 0
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, o = k * 4, dx = (h[i < nx - 1 ? k + 1 : k] - h[i ? k - 1 : k]) / (2 * cell), dz = (h[j < nz - 1 ? k + nx : k] - h[j ? k - nx : k]) / (2 * cell)
      data[o] = half(h[k]); data[o + 1] = half(dx); data[o + 2] = half(dz); data[o + 3] = half(foam[k]); most = Math.max(most, Math.abs(h[k]), Math.abs(v[k]) * 4, foam[k] * 0.1)
    }
    texture.needsUpdate = true; if (most < 0.0006) calm++
  }
  return {
    texture, size: new T.Vector2(wide, deep),
    /** Gives the water a speed (units per 1/60 s) round a point. */
    push(x, z, r, power, white = 0) { each(x, z, r, (k, w) => { v[k] += power * w; if (white) foam[k] = Math.min(1, foam[k] + white * w) }) },
    /** A long wave through the whole tank. */
    slosh(power, bends = 3) { for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) v[j * nx + i] += power * Math.cos(Math.PI * bends * i / nx) * (0.7 + 0.3 * j / nz); calm = 0 },
    height(x, z) { return h[Math.round(clamp(row(z), 0, nz - 1)) * nx + Math.round(clamp(column(x), 0, nx - 1))] },
    slope(x, z) { return [(this.height(x + 0.2, z) - this.height(x - 0.2, z)) / 0.4, (this.height(x, z + 0.2) - this.height(x, z - 0.2)) / 0.4] },
    move(dt) { if (calm > 30) return; left = Math.min(left + dt, 0.05); let any = false; while (left >= 1 / 60) { step(); left -= 1 / 60; any = true } if (any) send() }
  }
}

/** For shaders: pool (texture), poolSize, time and level must be uniforms. */
export const wavesGLSL = `uniform sampler2D pool;uniform vec2 poolSize;uniform float time,level;
vec4 cell(vec2 p){return texture2D(pool,p/poolSize+.5);}
float swell(vec2 p){return 0.0120*sin(p.x*1.31+p.y*0.52+time*1.05)+0.0090*sin(p.x*-0.83+p.y*1.94+time*1.40)+0.0055*sin(p.x*2.90+p.y*-1.37+time*-1.75)+0.0032*sin(p.x*1.13+p.y*4.30+time*2.30)+0.0026*sin(p.x*-4.60+p.y*2.20+time*2.60);}
float wave(vec2 p){return cell(p).r+swell(p);}
vec2 slopes(vec2 p){return cell(p).gb+vec2(0.0157,0.0062)*cos(p.x*1.31+p.y*0.52+time*1.05)+vec2(-0.0075,0.0175)*cos(p.x*-0.83+p.y*1.94+time*1.40)+vec2(0.0159,-0.0075)*cos(p.x*2.90+p.y*-1.37+time*-1.75)+vec2(0.0036,0.0138)*cos(p.x*1.13+p.y*4.30+time*2.30)+vec2(-0.0120,0.0057)*cos(p.x*-4.60+p.y*2.20+time*2.60);}`
export const causticGLSL = `float caustic(vec2 q){float t=time*.5+23.;vec2 p=q-250.,i=p;float c=1.;for(int n=0;n<4;n++){float s=t*(1.-3.5/float(n+1));i=p+vec2(cos(s-i.x)+sin(s+i.y),sin(s-i.y)+cos(s+i.x));c+=1./length(vec2(p.x*.005/sin(i.x+s),p.y*.005/cos(i.y+s)));}return clamp(pow(abs(1.17-pow(c*.25,1.4)),8.),0.,1.);}`
/** Reads the picture of the world under water where a point in space would be seen. Its alpha is 0 where there is nothing. */
export const beneathGLSL = `uniform sampler2D beneath;uniform mat4 projectionMatrix;uniform vec4 patchAt;
vec4 look(vec3 q){vec4 c=projectionMatrix*viewMatrix*vec4(q,1.);return texture2D(beneath,(c.xy/c.w*.5+.5)*patchAt.xy+patchAt.zw);}`

/**
 * One extra picture a frame, taken while `mesh` is about to be drawn: only what is under water.
 * keep(): objects that belong in the picture. Everything else of the scene is left out.
 */
export function beneath(mesh, uniforms, keep, area) {
  let target = null, busy = false
  const size = new T.Vector2(), none = new T.Texture()
  uniforms.beneath = { value: none }; uniforms.patchAt = { value: new T.Vector4(1, 1, 0, 0) }
  mesh.onBeforeRender = (renderer, scene, camera) => {
    if (busy) return
    renderer.getDrawingBufferSize(size)
    // The picture holds only the band of the window where the tank is.
    const ratio = renderer.getPixelRatio(), [y0, y1] = area(), scale = Math.min(1, Math.sqrt(2.6e6 / (size.x * (y1 - y0) * ratio))), k = ratio * scale
    const w = Math.ceil(size.x * scale), h = Math.ceil((y1 - y0) * k / 32) * 32, whole = size.y * scale, low = Math.round(whole - y1 * k)
    if (!target) {
      const deep = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float')
      target = new T.WebGLRenderTarget(w, h, { type: deep ? HALF : BYTE, samples: w * h > 1.7e6 ? 2 : 4 })
    } else if (target.width !== w || target.height !== h) target.setSize(w, h)
    target.viewport.set(0, -low, w, whole); uniforms.patchAt.value.set(1, whole / h, 0, -low / h)
    const kept = new Set(keep()), off = []
    scene.traverse(o => { if ((o.isMesh || o.isLine) && !kept.has(o) && o.visible) { o.visible = false; off.push(o) } })
    const shown = [...kept].filter(o => o.userData.wetOnly); for (const o of shown) o.visible = true
    const before = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate
    busy = true; uniforms.beneath.value = none; uniforms.dive.value = 1; renderer.shadowMap.autoUpdate = false
    renderer.setRenderTarget(target); renderer.state.buffers.depth.setMask(true); renderer.render(scene, camera)
    renderer.setRenderTarget(before); renderer.shadowMap.autoUpdate = auto; uniforms.dive.value = 0; uniforms.beneath.value = target.texture; busy = false
    for (const o of off) o.visible = true; for (const o of shown) o.visible = false
  }
}

/** The floor round a tank: soft contact shadows, and the blue light that the sun sends through the water. */
export function spill({ wide, deep, corner, low, level, feet, uniforms }) {
  const material = new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { ...uniforms, box: { value: new T.Vector3(wide / 2, deep / 2, corner) }, low: { value: low }, feet: { value: new T.Vector2(...feet) }, sun: { value: new T.Vector3(-0.85, 1, 0.42) }, power: { value: 1 }, ink: { value: new T.Color('#0a3558') }, beam: { value: new T.Color('#8ff0ff') } },
    vertexShader: 'varying vec3 at;void main(){at=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(at,1.);}',
    fragmentShader: `varying vec3 at;uniform vec3 box,sun,ink,beam;uniform vec2 feet;uniform float low,power,time,level;${causticGLSL}
float gap(vec2 p){vec2 q=abs(p)-box.xy+box.z;return length(max(q,0.))+min(max(q.x,q.y),0.)-box.z;}
void main(){vec2 p=at.xz,s=sun.xz/sun.y;float d=gap(p),glow=0.;
for(int i=0;i<8;i++){float y=mix(low,level,(float(i)+.5)/8.);glow+=smoothstep(.12,-.3,gap(p+s*y))/8.;}
float base=max(smoothstep(.25,-.15,gap(p+s*.2)),smoothstep(.25,-.2,gap(p+s*low)));
glow*=(1.-base*.8)*smoothstep(-.1,.4,d);glow=max(glow,.34*exp(-max(d,0.)*.9)*smoothstep(.0,.5,d));
vec2 f=abs(p)-feet;float dark=.62*exp(-max(d+.12,0.)*4.2)+.3*exp(-max(d,0.)*1.1)+.55*exp(-dot(f,f)*5.);
dark=clamp(dark,0.,.8);
if(glow<.015&&dark<.01)discard;
float web=glow>.02?caustic(p*1.5)+.6*caustic(p*.8+7.):0.;float a=clamp(glow*(.62+web*1.3),0.,.96)*power;
gl_FragColor=vec4(mix(ink,beam,a/max(a+dark*(1.-a),.001)),a+dark*(1.-a));
#include <colorspace_fragment>
}`
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(wide + 14, deep + 14).rotateX(-Math.PI / 2), material); mesh.position.y = 0.004; mesh.renderOrder = 0.5
  return mesh
}
