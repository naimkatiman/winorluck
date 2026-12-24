// Water for the scenes: a solid block with a bright moving surface, foam where things meet it, and light that plays below it.
// No extra render pass: what the surface mirrors is worked out from the few things that can stand in it.
import { T } from './kit.js'

const f = x => x.toFixed(4)
/** A net of light, as on the floor of a pool. Repeats every 1. */
const net = `
float net(vec2 at,float time){vec2 p=mod(at*6.28318,6.28318)-250.,i=p;float c=1.;
  for(int n=0;n<3;n++){float t=time*(1.-3.5/float(n+1));i=p+vec2(cos(t-i.x)+sin(t+i.y),sin(t-i.y)+cos(t+i.x));c+=1./length(vec2(p.x/(sin(i.x+t)/.005),p.y/(cos(i.y+t)/.005)));}
  c=1.17-pow(c/3.,1.4);return clamp(pow(abs(c),8.),0.,1.);}`
/** The same small waves for the shape and for the light on it: height in x, slope in yz. */
const waves = `
vec3 waves(vec2 p,float t){
  float a=p.x*2.1+p.y*1.3+t,b=p.x*-1.6+p.y*2.9-t*1.2,c=p.x*4.3-p.y*3.1+t*1.7;
  return vec3(sin(a)*.5+sin(b)*.35+sin(c)*.15,cos(a)*.5*2.1-cos(b)*.35*1.6+cos(c)*.15*4.3,cos(a)*.5*1.3+cos(b)*.35*2.9-cos(c)*.15*3.1);}`

/** Shared by everything that belongs to one body of water. */
export const waterState = () => ({ tide: { value: 0 }, night: { value: 0 }, dive: { value: 0 } }) // dive: 1 while the camera itself is under water

/** Paints the part of a material that is under water: bluer with depth, with moving light. `split`: colours above and below. */
export function submerge(material, state, level, { split, light = 1, fade = 1 } = {}) {
  const before = material.onBeforeCompile; material.customProgramCacheKey = () => `under water ${level} ${light} ${fade} ${!!split} ${material.vertexColors}`
  material.onBeforeCompile = s => {
    before?.call(material, s); s.uniforms.tide = state.tide; s.uniforms.dusk = state.night; s.uniforms.dive = state.dive
    if (split) { s.uniforms.dry = { value: new T.Color(split[0]) }; s.uniforms.wet = { value: new T.Color(split[1]) } }
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSub;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 sub=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nsub=instanceMatrix*sub;\n#endif\nvSub=(modelMatrix*sub).xyz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSub;uniform float tide,dusk,dive;${split ? 'uniform vec3 dry,wet;' : ''}${net}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float under=${f(level)}-vSub.y,sunk=smoothstep(-.012,.012,under);
        ${split ? 'diffuseColor.rgb*=mix(dry,wet,sunk);' : ''}
        diffuseColor.rgb=mix(diffuseColor.rgb,mix(diffuseColor.rgb*mix(vec3(1.),vec3(.12,.5,.78),${f(Math.min(1, fade * 1.2))}),vec3(.002,.045,.2),(1.-exp(-under*.62))*${f(fade)}),sunk);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if(under>0.)totalEmissiveRadiance+=vec3(.1,.5,.7)*net(vSub.xz*.42+vSub.y*.19,tide*.7)*exp(-under*.55)*${f(light * 0.75)}*(1.-.55*dusk);`)
      .replace('#include <opaque_fragment>', 'outgoingLight=mix(outgoingLight,vec3(.004,.17,.42)*(1.-.6*dusk),dive*step(0.,under)*(1.-exp(-max(0.,length(vViewPosition)-2.5)*.17)));\n#include <opaque_fragment>')
  }
  return material
}

/**
 * The water itself, for a body that follows a way (see ride.js): geometry needs `position`, `normal` and `lane` = (years, side).
 * o: { state, level, shore, front, from, to, perYear, span, mine, posts, lip }
 * uniforms: track (heights above the water, 1024 steps), toy (years, side, size, wake), dips (years, side, size) of other things standing in it.
 */
export function waterMaterial(o) {
  const heights = new Float32Array(1024), track = new T.Texture()
  track.image = { data: heights, width: 1024, height: 1 }; track.isDataTexture = true; track.format = 1028; track.type = 1015 // one float for each step
  track.minFilter = track.magFilter = 1003; track.generateMipmaps = false; track.flipY = false; track.unpackAlignment = 1; track.needsUpdate = true
  const uniforms = { track: { value: track }, toy: { value: new T.Vector4(0, 0, 0.3, 0) }, dips: { value: [new T.Vector3(0, 0, 0), new T.Vector3(0, 0, 0)] }, stretch: { value: 1 }, ring: { value: new T.Vector3(0, 0, 1) }, land: { value: new T.Color('#ffffff') }, mirror: { value: 1 } }
  const material = new T.MeshStandardMaterial({ color: '#ffffff', transparent: true, depthWrite: false, roughness: 0.09, envMapIntensity: 1 })
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms, { tide: o.state.tide, dusk: o.state.night })
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 lane;attribute vec2 along;varying vec2 vLane,vAlong;varying vec3 vSpot;varying float vTop;uniform float tide,stretch;${waves}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float d=${f(o.level)}-position.y;vTop=normal.y;vLane=lane;vAlong=along;
        transformed.y=${f(o.level)}-(d<.2?d:.2+(d-.2)*stretch);
        transformed.y+=waves(position.xz,tide).x*.022*smoothstep(.2,.0,d);vSpot=transformed;`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vLane,vAlong;varying vec3 vSpot;varying float vTop;uniform float tide,dusk,mirror;uniform highp sampler2D track;uniform vec4 toy;uniform vec3 dips[2];uniform vec3 ring;uniform vec3 land;vec3 facing;float foam,top,deep;
      ${net}${waves}
      float trackAt(float t){float x=clamp(t/${f(o.span)},0.,1.)*1023.;int i=int(x);return mix(texelFetch(track,ivec2(i,0),0).r,texelFetch(track,ivec2(min(i+1,1023),0),0).r,fract(x));}`)
      .replace('#include <color_fragment>', `
        top=smoothstep(.35,.85,vTop);deep=max(0.,${f(o.level)}-vSpot.y);
        float light=net(vSpot.xz*.36,tide*.6),fine=net(vSpot.zx*.9+3.1,tide*.8);
        float wob=waves(vSpot.xz*2.6,tide*1.6).x;
        // ---- foam: along the banks, round the posts, where the track dives, round the toy
        float across=vLane.y,t=vLane.x;
        foam=smoothstep(.13+.05*wob,.05+.04*wob,across-(${f(o.shore)}));
        foam=max(foam,.55*smoothstep(.03,.0,abs(across-(${f(o.shore)})-.23-.05*wob)));
        float high=trackAt(t),inside=step(${f(o.railFrom)},t)*step(t,${f(o.span)}+.4);
        vec2 q=vec2((fract(t/${f(o.posts)}+.5)-.5)*${f(o.posts * o.perYear)},across-(${f(o.mine)}));float r=length(q);
        foam=max(foam,inside*step(.03,high)*max(smoothstep(.066,.05,r),.55*smoothstep(.02,.0,abs(r-.082-.014*wob))));
        foam=max(foam,inside*smoothstep(.13,.02,abs(high+.04))*smoothstep(.3+.06*wob,.2+.06*wob,abs(across-(${f(o.mine)}))));
        for(int i=0;i<2;i++)if(dips[i].z>0.){float e=length(vec2((t-dips[i].x)*${f(o.perYear)},across-dips[i].y));foam=max(foam,max(smoothstep(dips[i].z+.03,dips[i].z,e),.7*smoothstep(.025,.0,abs(e-dips[i].z-.075-.02*wob))));}
        vec2 w=vec2((t-toy.x)*${f(o.perYear)},across-toy.y)/toy.z;float e=length(w*vec2(.82,1.12));
        foam=max(foam,max(smoothstep(1.12,1.0,e)*.9,.55*smoothstep(.07,.0,abs(e-1.3-.06*wob))));
        float tail=-w.x,arm=abs(abs(w.y)-.55-tail*.34);foam=max(foam,toy.w*smoothstep(.16+.05*wob,.02,arm)*smoothstep(.2,.7,tail)*smoothstep(6.,1.2,tail)*.85);
        foam=max(foam,ring.z<1.?(1.-ring.z)*smoothstep(.07,.0,abs(length(vec2((t-ring.x)*${f(o.perYear)},across-ring.y))-.15-ring.z*.75)):0.);
        foam*=top;
        // ---- colour: bright on top, darker with depth in the block
        vec3 bright=mix(vec3(.004,.29,.62),vec3(.012,.46,.74),.5+.5*waves(vSpot.xz*.8,tide*.6).x);
        bright=mix(bright,vec3(.36,.86,.96),light*.75+fine*.22);
        vec3 body=mix(vec3(.012,.36,.68),vec3(.001,.05,.22),1.-exp(-deep*.9));
        float lip=smoothstep(.14,.02,deep)*(1.-top);
        body=mix(body,vec3(.55,.93,1.),lip*.75);
        diffuseColor.rgb=mix(body,bright,top);
        diffuseColor.a=mix(mix(.46,.27,smoothstep(0.,2.5,deep))+lip*.5,.78,top);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.),foam);diffuseColor.a=mix(diffuseColor.a,1.,foam);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(mix(.2,roughnessFactor,top),.8,foam);')
      .replace('#include <normal_fragment_maps>', `
        vec3 swell=waves(vSpot.xz,tide),chop=waves(vSpot.zx*2.7+1.3,tide*1.5);
        facing=normalize(vec3(-(swell.y*.05+chop.z*.03),1.,-(swell.z*.05+chop.y*.03)));
        normal=normalize(mix(normal,mat3(viewMatrix)*facing,top*(1.-foam*.6)));`)
      .replace('vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;', `
        vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
        if(top>.01&&mirror>0.){ // the mirror image of the track, its posts and the bank
          vec3 still=normalize(vec3(-(swell.y*.012+chop.z*.007),1.,-(swell.z*.012+chop.y*.007)));vec3 ray=reflect(normalize(vSpot-cameraPosition),still);float over=dot(ray.xz,vec2(-vAlong.y,vAlong.x)),on=dot(ray.xz,vAlong),see=1.-max(0.,dot(normalize(cameraPosition-vSpot),facing));
          float fresnel=.06+.8*see*see*see;vec3 seen=vec3(0.);float much=0.;
          float kb=(${f(o.shore)}-vLane.y)/over;
          if(kb>0.){float y=kb*ray.y;float m=smoothstep(.95,.7,y);seen=y<.3?vec3(.86,.9,.92):land;much=m;}
          float k=(${f(o.mine)}-vLane.y)/over;
          if(k>0.){float y=k*ray.y,at=vLane.x+k*on/${f(o.perYear)},h=trackAt(at);float ok=step(${f(o.railFrom)},at)*step(at,${f(o.span)}+.4)*step(.02,h);
            float bar=smoothstep(h-.24,h-.12,y)*smoothstep(h+.12,h+.02,y)*ok,leg=.2*smoothstep(h,0.,y)*ok;
            seen=mix(seen,vec3(1.,.45,.16),leg*.7);much=max(much,leg*.7);seen=mix(seen,vec3(.9,.16,.02),bar);much=max(much,bar*.45);float close=exp(-k*2.6);bar*=close;leg*=close;fresnel=mix(fresnel,max(fresnel,.1),max(bar,leg*.5));}
          float day=mix(1.,.3,dusk);
          outgoingLight=mix(outgoingLight,seen*day,much*fresnel*top*(1.-foam));diffuseColor.a=mix(diffuseColor.a,1.,fresnel*top);
        }`)
  }
  /** The same water from the inside: a bright moving ceiling and blue distance. Only shown while the camera is below. */
  const inside = new T.ShaderMaterial({ side: T.BackSide, uniforms: { tide: o.state.tide, dusk: o.state.night, stretch: uniforms.stretch },
    vertexShader: `varying vec3 vSpot,vEye;varying float vTop;uniform float tide,stretch;${waves}
      void main(){vec3 p=position;float d=${f(o.level)}-p.y;vTop=normal.y;p.y=${f(o.level)}-(d<.2?d:.2+(d-.2)*stretch)+waves(p.xz,tide).x*.03*smoothstep(.2,.0,d);vSpot=p;vec4 e=modelViewMatrix*vec4(p,1.);vEye=e.xyz;gl_Position=projectionMatrix*e;}`,
    fragmentShader: `varying vec3 vSpot,vEye;varying float vTop;uniform float tide,dusk;${net}
      void main(){float deep=max(0.,${f(o.level)}-vSpot.y),far=1.-exp(-max(0.,length(vEye)-1.5)*.16),shine=net(vSpot.xz*.5,tide*.8);
        vec3 side=mix(vec3(.02,.36,.66),vec3(.002,.07,.26),1.-exp(-deep*.7)),roof=mix(vec3(.05,.55,.82),vec3(.75,1.,1.),shine);
        vec3 c=mix(mix(side,roof,smoothstep(.4,.9,vTop)),vec3(.004,.17,.42),far*.85);gl_FragColor=vec4(c*(1.-.6*dusk),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })
  return { material, inside, uniforms, heights, dirty() { track.needsUpdate = true } }
}
