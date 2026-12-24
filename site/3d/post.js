// What a photographer adds to the bare scene: shade where things touch, a floor with a pool of light and long soft
// shadows, bulbs that glow and light what is near them, and a pace that steps down before a slow device stutters.
// The scene itself is still drawn straight to the page's canvas: signs, glass and edges stay exactly as sharp as they were.
import { T, clamp, ease } from './kit.js'
import { air, reading } from './film.js'

const seeing = 1, plain = `varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}`
const white = new T.Color('#ffffff')

/** Speed tiers, best first. ratio: most pixels per point; least: draws finer than the screen; shade: size of the shade picture; glow, soft: on or off. */
const tiers = [
  { ratio: 2, least: 1.5, shade: 0.5, steps: 6, shadow: 2048, glow: true, bake: 2 },
  { ratio: 2, shade: 0.5, steps: 5, shadow: 2048, glow: true, bake: 2 },
  { ratio: 1.5, shade: 0.5, steps: 3, shadow: 2048, glow: true, bake: 3 },
  { ratio: 1.25, shade: 0.34, steps: 3, shadow: 1024, glow: true, bake: 3 },
  { ratio: 1, shade: 0, steps: 3, shadow: 1024, glow: false, bake: 3 }
]

export function createPost(renderer, phone) {
  const lens = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), page = new T.Mesh(new T.PlaneGeometry(2, 2)), stagehand = new T.Scene(); page.frustumCulled = false; stagehand.add(page)
  const film = (fragmentShader, uniforms, more) => new T.ShaderMaterial({ vertexShader: plain, fragmentShader: `varying vec2 at;\n${fragmentShader}`, uniforms, depthTest: false, depthWrite: false, blending: T.NoBlending, ...more })
  const target = (more = {}) => new T.WebGLRenderTarget(4, 4, { depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false, ...more })
  const run = (material, to, area) => {
    page.material = material; renderer.setRenderTarget(to)
    if (to && area) { renderer.setScissorTest(true); to.scissorTest = true; to.scissor.set(...area); renderer.setRenderTarget(to) }
    renderer.render(stagehand, lens)
  }

  // ---- shade
  const near = target({ depthBuffer: true, minFilter: T.NearestFilter, magFilter: T.NearestFilter }), rough = target({ minFilter: T.NearestFilter, magFilter: T.NearestFilter }), fine = target({ minFilter: T.NearestFilter, magFilter: T.NearestFilter })
  near.depthTexture = new T.DepthTexture(4, 4, 1014); near.depthTexture.minFilter = near.depthTexture.magFilter = T.NearestFilter
  const shape = new T.MeshNormalMaterial({ side: T.DoubleSide, blending: T.NoBlending })
  const seen = { depth: { value: near.depthTexture }, turn: { value: near.texture }, lens: { value: new T.Vector4() }, off: { value: new T.Vector2() }, range: { value: new T.Vector2() }, span: { value: air.span }, area: { value: new T.Vector4() }, reach: { value: 0.9 }, up: { value: new T.Vector3() }, steps: { value: 5 } }
  const measure = film(/* glsl */`
    uniform sampler2D depth,turn;uniform vec4 lens,area;uniform vec2 off,range,span;uniform vec3 up;uniform float reach,steps;
    float far(ivec2 p){float d=texelFetch(depth,p,0).r;return d>=1.?1e4:range.x*range.y/(range.y-d*(range.y-range.x));}
    vec3 spot(vec2 p,float z){return vec3((p*lens.zw*2.-1.+off)*lens.xy*z,-z);}
    void main(){
      ivec2 me=ivec2(gl_FragCoord.xy);float z=far(me);if(z>9e3){gl_FragColor=vec4(1.,1.,1.,1.);return;}
      vec3 p=spot(gl_FragCoord.xy,z),v=normalize(-p),n=normalize(texelFetch(turn,me,0).rgb*2.-1.);
      p+=n*.006;
      float size=min(reach/(z*lens.y*2.*lens.w),140.),light=0.;
      float turnBy=(float((((me.x+me.y)&3)<<2)+(me.x&3))+.5)/16.,push=.25*(float((me.y-me.x)&3)+.5);
      for(int s=0;s<2;s++){
        float a=(float(s)+turnBy)*1.5707963;vec2 dir=vec2(cos(a),sin(a));
        vec3 flatDir=vec3(dir,0.),across=normalize(cross(flatDir,v)),along=flatDir-v*dot(flatDir,v),pn=n-across*dot(n,across);float len=length(pn)+1e-5;
        float g=sign(dot(along,pn))*acos(clamp(dot(pn,v)/len,-1.,1.));vec2 top=vec2(-1.);
        for(int k=0;k<6;k++){if(float(k)>=steps)break;float t=(float(k)+push)/steps;vec2 d=dir*(1.2+size*t*t);
          for(int side=0;side<2;side++){vec2 q=gl_FragCoord.xy+(side==0?d:-d);if(any(lessThan(q,area.xy))||any(greaterThanEqual(q,area.zw)))continue;
            float w=far(ivec2(q));if(w>9e3)continue;vec3 h=spot(floor(q)+.5,w)-p;float e=dot(h,h),c=dot(h,v)/sqrt(e+1e-6);c=mix(c,-1.,clamp(e/(reach*reach),0.,1.));
            if(side==0)top.x=max(top.x,c);else top.y=max(top.y,c);}}
        float h0=-acos(clamp(top.y,-1.,1.)),h1=acos(clamp(top.x,-1.,1.));h0=g+max(h0-g,-1.5707963);h1=g+min(h1-g,1.5707963);
        light+=len*.25*((cos(g)+2.*h0*sin(g)-cos(2.*h0-g))+(cos(g)+2.*h1*sin(g)-cos(2.*h1-g)));
      }
      float ao=clamp(light*.5,0.,1.),far01=clamp((z-span.x)/span.y,0.,1.)*255.;gl_FragColor=vec4(pow(ao,1.35),floor(far01)/255.,fract(far01),step(.9,dot(normalize(texelFetch(turn,me,0).rgb*2.-1.),up)));
    }`, seen)
  const soften = film(/* glsl */`
    uniform sampler2D from;uniform vec2 span;
    ivec2 me,top;float deep(int x,int y){vec4 t=texelFetch(from,clamp(me+ivec2(x,y),ivec2(0),top),0);return (t.g+t.b/255.)*span.y;}
    float near(float a,float b){return abs(a)<abs(b)?a:b;}
    void main(){me=ivec2(gl_FragCoord.xy);top=textureSize(from,0)-1;vec4 c=texelFetch(from,me,0);float z=(c.g+c.b/255.)*span.y,sum=0.,much=0.;
      // Follow the slope of the surface, so that a floor seen from low down is smoothed too.
      vec2 slope=vec2(near(z-deep(-1,0),deep(1,0)-z),near(z-deep(0,-1),deep(0,1)-z));
      for(int i=-2;i<=1;i++)for(int j=-2;j<=1;j++){vec4 t=texelFetch(from,clamp(me+ivec2(i,j),ivec2(0),top),0);float w=exp(-abs((t.g+t.b/255.)*span.y-z-dot(slope,vec2(i,j)))*9.)*(1.-.95*abs(t.a-c.a));sum+=t.r*w;much+=w;}
      gl_FragColor=vec4(sum/much,c.g,c.b,c.a);}`, { from: { value: rough.texture }, span: { value: air.span } })

  // ---- the floor: soft shadows are first painted on a plan of the floor
  const plan = film(/* glsl */`
    uniform highp sampler2DShadow map;uniform mat4 sun;uniform vec4 place;uniform vec3 lamp;uniform float y;
    vec2 disc(float i,float n,float a){float t=i*2.3999632+a;return vec2(cos(t),sin(t))*sqrt((i+.5)/n);}
    void main(){
      vec2 xz=place.xy+(at-.5)*place.z;vec4 c=sun*vec4(xz.x,y,xz.y,1.);float s=1.;ivec2 me=ivec2(gl_FragCoord.xy);float a=(float((((me.x+me.y)&3)<<2)+(me.x&3))+.5)*.3926991; // sixteen turns, which the floor averages again
      if(all(greaterThan(c.xy,vec2(.002)))&&all(lessThan(c.xy,vec2(.998)))&&c.z<1.){
        c.z-=.0012;float tall=0.,hit=0.,wide=lamp.x;
        for(int i=0;i<14;i++){vec2 q=c.xy+disc(float(i),14.,a)*wide*3.4;float b0=1.-texture(map,vec3(q,c.z));if(b0>.01){float h=.25*(1.-texture(map,vec3(q,c.z-.25*lamp.y)));h+=.5*(1.-texture(map,vec3(q,c.z-.7*lamp.y)));h+=.9*(1.-texture(map,vec3(q,c.z-1.4*lamp.y)));h+=1.5*(1.-texture(map,vec3(q,c.z-2.6*lamp.y)));h+=2.2*(1.-texture(map,vec3(q,c.z-4.4*lamp.y)));h+=3.*(1.-texture(map,vec3(q,c.z-7.*lamp.y)));tall+=h*b0;hit+=b0;}}
        if(hit>0.){float r=wide*clamp(tall/hit,.12,6.);s=0.;for(int i=0;i<26;i++)s+=texture(map,vec3(c.xy+disc(float(i),26.,a)*r,c.z));s/=26.;}
      }
      gl_FragColor=vec4(s,s,s,1.);}`, { map: { value: null }, sun: { value: new T.Matrix4() }, place: { value: new T.Vector4() }, lamp: { value: new T.Vector3() }, y: { value: 0 } })

  /** The floor of one scene. It keeps the two settings scenes already use: material.color and material.opacity. */
  function floor(x, z, wide) {
    const soft = target(); soft.setSize(phone ? 384 : 704, phone ? 384 : 704)
    const material = new T.ShaderMaterial({
      transparent: true, depthWrite: true, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      uniforms: { air: { value: air }, soft: { value: soft.texture }, place: { value: new T.Vector4(x, z, wide * 3.6, 0) }, color: { value: new T.Color('#0a3a60') }, core: { value: new T.Color('#062038') }, pool: { value: new T.Vector4(1, 0.98, 0.94, 0.4) }, much: { value: 0.34 }, ends: { value: new T.Vector2(-1e5, 1e5) }, middle: { value: new T.Vector3(x, z, wide) } },
      vertexShader: 'varying vec3 w,v;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;p=viewMatrix*p;v=-p.xyz;gl_Position=projectionMatrix*p;}',
      fragmentShader: /* glsl */`varying vec3 w,v;uniform sampler2D soft;uniform vec4 place,pool;uniform vec3 color,core,middle;uniform float much;uniform vec2 ends;
        #define FLOOR
        ${reading}
        void main(){
          vec2 u=(w.xz-place.xy)/place.z+.5,e=vec2(1.)/vec2(textureSize(soft,0)),far=(w.xz-middle.xy)/middle.z;
          float s=(texture(soft,u+e).r+texture(soft,u-e).r+texture(soft,u+vec2(e.x,-e.y)).r+texture(soft,u+vec2(-e.x,e.y)).r)*.25;
          float away=length(far*vec2(1.,1.1)),fade=1.-smoothstep(.75,1.75,away);s=1.-(1.-s)*fade;
          float touch=smoothstep(.1,.92,shadeAt(v.z)),lost=(1.-s)*much*1.55,close=(1.-touch)*.95*fade;
          float lit=pool.a*exp(-dot(far-vec2(-.12,.1),far-vec2(-.12,.1))*2.3)*(1.-(1.-s)*.85)*touch;
          vec3 hue=mix(color,core,clamp(close*1.4,0.,1.));float dark=1.-(1.-lost)*(1.-close);
          vec4 c=vec4(pool.rgb*lit,lit);c=vec4(hue*dark,dark)+c*(1.-dark);
          c*=smoothstep(ends.x,ends.x+110.,gl_FragCoord.y)*(1.-smoothstep(ends.y-110.,ends.y,gl_FragCoord.y)); // no hard line where the next section begins
          gl_FragColor=c;
          gl_FragColor+=vec4(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.*step(.002,c.a);
        }`
    })
    material.color = material.uniforms.color.value
    material.onBeforeRender = () => { material.uniforms.much.value = material.opacity }
    const mesh = new T.Mesh(new T.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), material); mesh.renderOrder = -5; mesh.layers.enable(seeing); mesh.userData.floor = true
    return { mesh, soft, material }
  }

  // ---- glow
  const small = target({ type: T.HalfFloatType }), blurA = target({ type: T.HalfFloatType }), blurB = target({ type: T.HalfFloatType }), wideA = target({ type: T.HalfFloatType }), wideB = target({ type: T.HalfFloatType })
  const blur = film('uniform sampler2D from;uniform vec2 step;void main(){vec4 c=texture(from,at)*.196;for(int i=1;i<5;i++){float k=float(i),w=exp(-k*k*.11)*.196;c+=(texture(from,at+step*k)+texture(from,at-step*k))*w;}gl_FragColor=c;}', { from: { value: null }, step: { value: new T.Vector2() } })
  const add = film('uniform sampler2D a,b;uniform float much;void main(){vec3 c=texture(a,at).rgb*.55+texture(b,at).rgb*1.;c*=much;c=c/(1.+max(c.r,max(c.g,c.b))*.35);gl_FragColor=vec4(sqrt(c)*sqrt(clamp(c*1.4,0.,1.)),0.);}', { a: { value: blurA.texture }, b: { value: wideA.texture }, much: { value: 1 } }, { blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, transparent: true })
  const spark = () => new T.ShaderMaterial({
    side: T.DoubleSide, depthTest: false, depthWrite: false, blending: T.NoBlending, uniforms: { hue: { value: new T.Color() }, depth: { value: near.depthTexture }, range: seen.range, size: { value: new T.Vector2() } },
    vertexShader: `varying float z;varying vec3 c;void main(){vec4 p=vec4(position,1.);c=vec3(1.);
      #ifdef USE_INSTANCING
      p=instanceMatrix*p;
      #endif
      #ifdef USE_INSTANCING_COLOR
      c=instanceColor.rgb;
      #endif
      #ifdef USE_COLOR
      c*=color.rgb;
      #endif
      p=modelViewMatrix*p;z=-p.z;gl_Position=projectionMatrix*p;}`,
    fragmentShader: 'varying float z;varying vec3 c;uniform vec3 hue;uniform sampler2D depth;uniform vec2 range,size;void main(){float d=texture(depth,gl_FragCoord.xy*size).r;if(range.x*range.y/(range.y-d*(range.y-range.x))<z-.12)discard;gl_FragColor=vec4(hue*c,1.);}'
  })

  const hue = new T.Color(), spotAt = new T.Vector3(), matrix = new T.Matrix4()
  let tier = tiers[phone ? 2 : 1], width = 0, height = 0, night = false

  /** Finds what is solid, what glows, once in a while: scenes add and hide things as they play. */
  function study(s) {
    const p = s.post; p.sparks.length = 0
    s.scene.traverse(o => {
      if (o.isLight) return o.layers.enable(seeing)
      if (!o.isMesh || o.userData.floor) return
      const m = Array.isArray(o.material) ? o.material[0] : o.material
      if (m.visible && !m.transparent && m.depthWrite && !o.userData.airy) o.layers.enable(seeing); else o.layers.disable(seeing)
      const power = o.userData.glow
      if (m.visible && (power || m.isMeshStandardMaterial && !m.emissiveMap && m.emissive.r + m.emissive.g > 0.5)) p.sparks.push(o)
    })
    for (const o of p.sparks) if (!p.twins.has(o)) {
      const t = o.isInstancedMesh ? new T.InstancedMesh(o.geometry, spark(), 1) : new T.Mesh(o.geometry, spark()); t.matrixAutoUpdate = false; t.matrixWorldAutoUpdate = false; t.frustumCulled = false
      t.size = 1; if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); if (!o.isInstancedMesh) t.size = Math.min(1, (0.3 / (o.geometry.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis())) ** 1.4) // a lit wall does not dazzle like a bulb
      if (o.geometry.attributes.color && (o.userData.glow || o.material.vertexColors)) t.material.vertexColors = true
      p.twins.set(o, t); p.lights.add(t)
    }
  }
  const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true }

  return {
    get ratio() { return Math.min(tier.ratio, Math.max(devicePixelRatio, tier.least ?? 0)) }, get dark() { return night }, floor, last: tiers.length - 1,
    join(s) { s.post = { sparks: [], twins: new Map(), lights: new T.Scene(), beat: 0, warm: 0, bulbs: [] } },
    setTier(n) { tier = tiers[n]; seen.steps.value = tier.steps; return tier },
    size(w, h, ratio) {
      width = w; height = h
      const k = (tier.shade || 0.34) * ratio, W = Math.max(4, Math.ceil(w * k)), H = Math.max(4, Math.ceil(h * k))
      near.setSize(W, H); rough.setSize(W, H); fine.setSize(W, H)
      const g = 0.25, gw = Math.max(4, Math.ceil(w * g)), gh = Math.max(4, Math.ceil(h * g)); small.setSize(gw, gh); blurA.setSize(gw, gh); blurB.setSize(gw, gh); wideA.setSize(gw >> 1, gh >> 1); wideB.setSize(gw >> 1, gh >> 1)
      air.size.set(W / (w * ratio), H / (h * ratio))
    },
    /** Before the scene is drawn: how much light reaches every point. */
    before(s, area, dt, still) {
      const p = s.post, camera = s.camera; camera.updateMatrixWorld();
      air.heart.set(...s.view.look).applyMatrix4(camera.matrixWorldInverse); air.room = 0.75 / s.reach
      spotAt.copy(s.sun.position).sub(s.sun.target.position).normalize().multiplyScalar(s.reach * 1.45); air.bright = spotAt.lengthSq(); spotAt.x += s.view.look[0]; spotAt.y += s.view.look[1]; spotAt.z += s.view.look[2]; air.lamp.copy(spotAt).applyMatrix4(camera.matrixWorldInverse)
      if (p.beat++ % 15 === 0 || still) study(s)
      const want = tier.shade ? 1 : 0; p.on = p.on === undefined ? want : ease(p.on, want, 5, dt); if (p.on < 0.02) p.on = 0; air.on = p.on > 0.98 ? 1 : p.on
      const glowing = tier.glow && p.sparks.length
      if (air.on || glowing) {
        const W = near.width, H = near.height, kx = W / width, ky = H / height, box = [0, Math.floor(area[0] * ky), W, Math.ceil(area[1] * ky)]
        camera.layers.set(seeing); s.scene.overrideMaterial = shape; const auto = renderer.shadowMap.autoUpdate, own = s.sun.shadow.autoUpdate; renderer.shadowMap.autoUpdate = false
        near.scissorTest = true; near.scissor.set(...box); near.viewport.set(0, 0, W, H); renderer.setRenderTarget(near)
        s.ground.position.y += 0.06; renderer.render(s.scene, camera); s.ground.position.y -= 0.06; s.ground.updateMatrixWorld() // a hair up, or this picture sees the undersides of the sets, which the real one never shows
        s.scene.overrideMaterial = null; camera.layers.set(0); renderer.shadowMap.autoUpdate = auto; s.sun.shadow.autoUpdate = own; s.scene.matrixWorldAutoUpdate = false
        seen.range.value.set(camera.near, camera.far)
        if (air.on) {
          const e = camera.projectionMatrix.elements; seen.up.value.set(0, 1, 0).transformDirection(camera.matrixWorldInverse); seen.lens.value.set(1 / e[0], 1 / e[5], 1 / W, 1 / H); seen.off.value.set(e[8], e[9]); air.span.set(camera.near, camera.far - camera.near)
          seen.area.value.set(0, box[1], W, box[1] + box[3]); seen.reach.value = s.shadeReach ?? 0.95
          run(measure, rough, box); run(soften, fine, box); air.ao = fine.texture
        }
        renderer.setRenderTarget(null)
      }
      const map = s.sun.shadow.map
      if (map && s.ground.visible && (p.beat % tier.bake === 0 || still)) {
        const u = plan.uniforms, c = s.sun.shadow.camera, k = s.floor3.material.uniforms, deep = c.far - c.near
        u.map.value = map.depthTexture; u.sun.value.copy(s.sun.shadow.matrix); u.place.value.copy(k.place.value); u.y.value = s.ground.position.y; u.lamp.value.set((s.softness ?? 0.13) / (c.right - c.left), 1 / deep, 0)
        run(plan, s.floor3.soft); renderer.setRenderTarget(null)
      }
    },
    /** After the scene is drawn: the glow of its lamps, as light that is added to the picture. */
    after(s, area) {
      s.scene.matrixWorldAutoUpdate = true
      const p = s.post; if (!tier.glow || !p.sparks.length) return
      let any = false
      for (const [o, t] of p.twins) {
        const m = o.material, own = o.userData.glow, power = own ? own() : m.emissiveIntensity
        hue.copy(own ? white : m.emissive).multiplyScalar(power); t.visible = p.sparks.includes(o) && power > 0.3 && shown(o)
        if (!t.visible) continue
        any = true; t.matrixWorld.copy(o.matrixWorld); t.material.uniforms.hue.value.copy(hue).multiplyScalar(t.size); t.material.uniforms.size.value.set(1 / small.width, 1 / small.height)
        if (o.isInstancedMesh) { t.instanceMatrix = o.instanceMatrix; t.instanceColor = o.instanceColor; t.count = o.count }
      }
      if (!any) return
      const k = small.height / height, box = [0, Math.floor(area[0] * k), small.width, Math.ceil(area[1] * k)], half = [0, box[1] >> 1, wideA.width, (box[3] >> 1) + 1]
      small.scissorTest = true; small.scissor.set(...box); renderer.setRenderTarget(small); renderer.render(p.lights, s.camera)
      const go = (from, to, x, y, a) => { blur.uniforms.from.value = from.texture; blur.uniforms.step.value.set(x / to.width, y / to.height); run(blur, to, a) }
      go(small, blurB, 1, 0, box); go(blurB, blurA, 0, 1, box); go(blurA, wideB, 2.2, 0, half); go(wideB, wideA, 0, 2.2, half)
      renderer.setRenderTarget(null); add.uniforms.much.value = night ? 1.15 : 0.8; renderer.autoClear = false; page.material = add; renderer.render(stagehand, lens); renderer.autoClear = true
    },
    /** At night the lamps of a scene light it: neighbours shine together as one of two warm lights. */
    practicals(s, on) {
      const p = s.post; night = on
      if (on && !p.bulbs.length) { p.bulbs = [0, 1].map(() => { const l = new T.PointLight('#ffb870', 0, 9, 1.7); l.layers.enable(seeing); l.goal = new T.Vector3(); l.sum = 0; s.scene.add(l); return l }) }
      if (!on) { for (const l of p.bulbs) l.removeFromParent(); p.bulbs = [] }
    },
    shine(s, dt) {
      const p = s.post; if (!p.bulbs.length) return
      const list = []; let middle = 0, all = 0
      for (const o of p.sparks) {
        const own = o.userData.glow, power = own ? own() : o.material.emissiveIntensity; if (power < 0.3 || !shown(o)) continue
        const count = o.isInstancedMesh ? Math.min(o.count, 64) : 1; if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere()
        for (let i = 0; i < count; i++) { spotAt.copy(o.geometry.boundingSphere.center); if (o.isInstancedMesh) { o.getMatrixAt(i, matrix); spotAt.applyMatrix4(matrix) } spotAt.applyMatrix4(o.matrixWorld); list.push([spotAt.x, spotAt.y, spotAt.z, power]); middle += spotAt.x * power; all += power }
      }
      if (all) middle /= all
      p.bulbs.forEach((l, side) => {
        let x = 0, y = 0, z = 0, sum = 0; for (const b of list) if ((b[0] > middle) === !!side) { x += b[0] * b[3]; y += b[1] * b[3]; z += b[2] * b[3]; sum += b[3] }
        if (sum) { l.goal.set(x / sum, y / sum - 0.25, z / sum + 0.95); if (!l.sum) l.position.copy(l.goal); l.position.lerp(l.goal, 1 - Math.exp(-6 * dt)) }
        l.sum = ease(l.sum, Math.min(9, 2.2 * Math.sqrt(sum)), 6, dt); l.intensity = l.sum * (s.practical ?? 1)
      })
    }
  }
}

/** Watches the time between pictures. Steps down soon when it gets slow and up again when there has been time to spare. */
export function pace(start, last, change) {
  let at = start, list = [], calm = 0, hold = 0, wait = 5, fixed = false, beat = 16.7
  return {
    get at() { return at },
    /** Loading and scene changes are not the device's fault. */
    rest(n = 40) { hold = Math.max(hold, n); list.length = 0 },
    hold(n) { fixed = true; if (n !== at) { at = n; change(n) } },
    tick(ms) {
      if (fixed) return
      if (hold > 0) { hold--; return }
      if (ms > 250) return
      list.push(ms); if (list.length < 45) return
      list.sort((a, b) => a - b); const middle = list[22], slow = list[38]; list.length = 0
      if (middle < beat * 0.8) beat = Math.max(16.7, middle)
      if (middle > beat * 1.26 || slow > beat * 2.04 && middle > beat * 1.08) {
        // Even the plainest picture comes at the same slow, steady beat: then the browser is saving power, and the picture is not to blame.
        if (at === last && middle < 36 && slow < middle * 1.06) { beat = middle; at = start; calm = 0; change(at); hold = 50; return }
        calm = 0; if (at < last) { at += middle > 40 && at < last - 1 ? 2 : 1; wait = Math.min(240, wait * 2); change(at); hold = 50 }
      } else if (middle < beat * 1.055 && slow < beat * 1.14 && at > (beat > 20 ? start : 0)) { if (++calm >= wait) { calm = 0; at--; change(at); hold = 50 } } else calm = 0
    }
  }
}
