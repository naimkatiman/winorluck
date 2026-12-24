// How every paint and metal in the scenes answers light. It changes the shader text of three.js once, before any
// material is built: a film curve, fine unevenness in lacquer and metal, and shade where parts touch (see post.js).
import * as T from './three.js'

/** A small block of random numbers, tiled through space: unevenness that needs no pictures and no texture coordinates. */
function speckle(n = 32) {
  let seed = 7; const next = () => (seed = seed * 16807 % 2147483647) / 2147483647, data = new Uint8Array(n * n * n * 4)
  for (let i = 0; i < data.length; i++) data[i] = 40 + next() * 176
  const t = new T.Data3DTexture(data, n, n, n)
  Object.assign(t, { format: 1023, type: 1009, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, wrapR: T.RepeatWrapping, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true, needsUpdate: true })
  return t
}
const blank = new T.Texture({ data: new Uint8Array([255, 0, 0, 255]), width: 1, height: 1 })
Object.assign(blank, { isDataTexture: true, minFilter: T.NearestFilter, magFilter: T.NearestFilter, generateMipmaps: false, needsUpdate: true })

/** Shared by all materials, by reference: one change here reaches every paint. `ao` holds shade and distance per point. */
export const air = { ao: blank, blank, grain: speckle(), size: new T.Vector2(1, 1), span: new T.Vector2(0, 1), on: 0, fine: 1, lamp: new T.Vector3(), heart: new T.Vector3(), bright: 100, room: 0 }

export const reading = /* glsl */`
#define AIR
struct Air { sampler2D ao; highp sampler3D grain; vec2 size; vec2 span; vec3 lamp; vec3 heart; float on; float fine; float bright; float room; };
uniform Air air;
/** Shade at this point of the screen, from the four nearest measured points at about the same distance. */
float shadeAt(float z){
  if(air.on<=0.)return 1.;
  vec2 p=gl_FragCoord.xy*air.size-.5;ivec2 i=ivec2(floor(p)),top=textureSize(air.ao,0)-1;vec2 f=fract(p);float sum=0.,much=1e-5;
  for(int k=0;k<4;k++){ivec2 o=ivec2(k&1,k>>1);vec4 t=texelFetch(air.ao,clamp(i+o,ivec2(0),top),0);
    float d=air.span.x+(t.g+t.b/255.)*air.span.y,w=(o.x==1?f.x:1.-f.x)*(o.y==1?f.y:1.-f.y)+.02;w*=1./(.004+abs(d-z)*abs(d-z)*4.+max(0.,abs(d-z)-.12)*9.);
    #ifdef FLOOR
    w*=t.a+.0005; // the floor only listens to what lies flat, not to the thin rims that stand on it
    #endif
    sum+=t.r*w;much+=w;}
  return mix(1.,sum/much,air.on);}`

T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace(/vec3 CustomToneMapping\([^}]*\}/, /* glsl */`
// Film: a little more contrast around the middle, a long soft shoulder, and hot colours that turn pale instead of flat.
vec3 filmShoulder(vec3 x){const float a=.6;vec3 y=max(x-a,0.)/(1.-a);return min(x,vec3(a))+(1.-a)*(1.-1./(1.+y+y*y*.35));}
vec3 CustomToneMapping(vec3 c){
  c=max(c*toneMappingExposure,0.);float l=dot(c,vec3(.25,.6,.15))+1e-5;c*=pow(l/.32,.14)*(l>.32?mix(1.,pow(l/.32,-.14),.65):1.);
  float peak=max(c.r,max(c.g,c.b))+1e-5;vec3 kept=c*(filmShoulder(vec3(peak)).x/peak),each=filmShoulder(c);
  return clamp(mix(kept,each,.45),0.,1.);}`)

// The key is a lamp that stands near the set, not the sun: what is closer to it is brighter, and its light turns across a flat side.
T.ShaderChunk.lights_fragment_begin = T.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
    #if defined( AIR ) && UNROLLED_LOOP_INDEX == 0
    if(air.room>0.){vec3 to=air.lamp-geometryPosition;float d=dot(to,to);directLight.direction=normalize(mix(directLight.direction,to/sqrt(d),.75));directLight.color*=clamp(pow(air.bright/d,1.35),.25,1.8);}
    #endif`)
// Small lamps in the scene spread light; their own mirror image would look like a hole burnt into the paint.
T.ShaderChunk.lights_fragment_begin = T.ShaderChunk.lights_fragment_begin.replace('getPointLightInfo( pointLight, geometryPosition, directLight );', `getPointLightInfo( pointLight, geometryPosition, directLight );
    {
    #if defined( AIR )
    vec3 mirror=reflectedLight.directSpecular;
    #ifdef USE_CLEARCOAT
    vec3 gleam=clearcoatSpecularDirect;
    #endif
    #endif`).replace('RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );', `RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    #if defined( AIR )
    reflectedLight.directSpecular=mix(mirror,reflectedLight.directSpecular,.12);
    #ifdef USE_CLEARCOAT
    clearcoatSpecularDirect=mix(gleam,clearcoatSpecularDirect,.04);
    #endif
    #endif
    }`)
// The studio has a size: a reflection shifts along a flat side, so that glossy panels get a sweep of light instead of one tone.
T.ShaderChunk.envmap_physical_pars_fragment = T.ShaderChunk.envmap_physical_pars_fragment
  .replace('vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );', `
  #ifdef AIR
  worldNormal=normalize(worldNormal+(vec4(-vViewPosition-air.heart,0.)*viewMatrix).xyz*air.room*.3);
  #endif
  vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );`)
  .replace('vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );', `
  #ifdef AIR
  reflectVec=normalize(reflectVec+(vec4(-vViewPosition-air.heart,0.)*viewMatrix).xyz*air.room);
  #endif
  vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );`)

const paint = T.ShaderLib.physical
paint.uniforms.air = { value: air }
paint.vertexShader = paint.vertexShader.replace('varying vec3 vViewPosition;', 'varying vec3 vViewPosition;\nvarying vec3 vGrain;').replace('#include <project_vertex>', `#include <project_vertex>
  vGrain=position;
  #ifdef USE_INSTANCING
  vGrain+=instanceMatrix[3].xyz*1.7;
  #endif`)
paint.fragmentShader = paint.fragmentShader.replace('varying vec3 vViewPosition;', `varying vec3 vViewPosition;\nvarying vec3 vGrain;\n${reading}`)
  // Lacquer is never perfectly even: handling marks in the gloss, and the soft waves of sprayed paint.
  .replace('#include <clearcoat_normal_fragment_begin>', `vec3 cloud=texture(air.grain,vGrain*.055).rgb-.5,ripple=texture(air.grain,vGrain*.62+cloud*.02).rgb-.5,dust=texture(air.grain,vGrain*2.3).rgb-.5;
  roughnessFactor=clamp(roughnessFactor*(1.+cloud.r*.9*air.fine)+(dust.g*.05+max(cloud.b,0.)*.16*metalnessFactor)*air.fine,.04,1.);
  normal=normalize(normal+(ripple*mix(.014,.02,metalnessFactor)+dust*mix(.02,.012,metalnessFactor))*air.fine);
  #include <clearcoat_normal_fragment_begin>
  #ifdef USE_CLEARCOAT
  clearcoatNormal=normalize(clearcoatNormal+ripple*.03*air.fine);
  #endif`)
  .replace('#include <lights_fragment_begin>', `#ifdef USE_CLEARCOAT
  material.clearcoatRoughness=clamp(material.clearcoatRoughness+(max(cloud.g,0.)*.3+dust.b*.03)*air.fine,.0525,1.);
  #endif
  #include <lights_fragment_begin>`)
  // Shade where things meet: all of the light from the room, and a part of the lamp's.
  .replace('#include <aomap_fragment>', `#include <aomap_fragment>
  #ifdef OPAQUE
  float shade=shadeAt(vViewPosition.z);
  if(shade<1.){
    vec3 bounce=max(vec3(shade),((shade*(2.0404*material.diffuseColor-.3324)+(-4.7951*material.diffuseColor+.6417))*shade+(2.7552*material.diffuseColor+.6903))*shade);
    float hidden=clamp(pow(clamp(dot(geometryNormal,geometryViewDir),0.,1.)+shade,exp2(-16.*material.roughness-1.))-1.+shade,0.,1.);
    reflectedLight.indirectDiffuse*=bounce;reflectedLight.indirectSpecular*=mix(hidden,1.,.15);reflectedLight.directDiffuse*=mix(vec3(1.),bounce,.5);reflectedLight.directSpecular*=mix(1.,shade,.4);
    #ifdef USE_CLEARCOAT
    clearcoatSpecularIndirect*=mix(shade,1.,.25);
    #endif
  }
  #endif`)
