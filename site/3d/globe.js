// The glass globe full of marbles on top of the machine. Its middle is at 0, 0, 0.
import { T, clamp, colours, enamel, metal, random, shadows, smooth } from './kit.js'
import { marbles } from './luck.js'

export function globeOf(size) {
  const group = new T.Group(), plain = new T.Color('#f7fbff'), tint = new T.Color()
  const radius = 0.5, nest = [], packing = random(5), gap = size * 2.02
  for (let l = 0; nest.length < 400 && l * gap * 0.82 < radius * 2; l++) {
    const y = -radius + size * 1.25 + l * gap * 0.82, wide = Math.sqrt(Math.max(0, (radius - size * 1.15) ** 2 - y * y))
    for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) {
      const x = (i + (j % 2 ? 0.5 : 0) + (l % 2 ? 0.25 : 0)) * gap, z = (j * 0.87 + (l % 2 ? 0.4 : 0)) * gap
      if (Math.hypot(x, z) <= wide) nest.push([x + (packing() - 0.5) * 0.02, y + (packing() - 0.5) * 0.03 + Math.hypot(x, z) * 0.05, z + (packing() - 0.5) * 0.02])
    }
  }
  nest.sort((a, b) => a[1] - b[1]); nest.length = Math.min(nest.length, marbles)
  const stock = new T.InstancedMesh(new T.SphereGeometry(size, 16, 10), new T.MeshPhysicalMaterial({ roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.03 }), marbles)
  // Deeper marbles get less light.
  nest.forEach(([x, y, z], i) => stock.setColorAt(i, tint.set('#7fb4d8').lerp(plain, smooth((y + radius * 0.75) / radius) * 0.75 + 0.25 * clamp(z / radius + 0.5)))); stock.castShadow = stock.receiveShadow = true; stock.frustumCulled = false
  const globe = new T.Mesh(new T.SphereGeometry(radius, 48, 32), new T.ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}',
    fragmentShader: 'varying vec3 n,v;void main(){vec3 a=normalize(n),b=normalize(v);float e=pow(1.-abs(dot(a,b)),2.6);float s=smoothstep(.93,.97,dot(a,normalize(vec3(-.55,.6,.62))));float w=smoothstep(.9,.94,dot(a,normalize(vec3(.72,.1,.6))))*.25;gl_FragColor=vec4(mix(vec3(.82,.94,1.),vec3(1.),s),clamp(.07+e*.75+s*.8+w,0.,1.));}'
  })); globe.renderOrder = 3
  const cap = new T.Group(), lid = metal('#ffc766', { roughness: 0.2 })
  cap.add(shadows(new T.Mesh(new T.LatheGeometry([[0, 0.1], [0.2, 0.095], [0.29, 0.05], [0.315, 0], [0.3, -0.03], [0.27, -0.03]].map(p => new T.Vector2(...p)), 40), lid)), shadows(new T.Mesh(new T.SphereGeometry(0.1, 24, 16).translate(0, 0.17, 0), enamel(colours.orange))))
  cap.position.y = radius * 0.87; group.add(stock, globe, cap)
  return { group, stock, nest }
}
