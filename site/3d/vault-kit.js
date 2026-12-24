// Shared by the vault and the contest table: a photographer's studio for polished metal, materials and small shapes.
import { T, clamp, colours, mix, sign } from './kit.js'

/** 32-bit to 16-bit floating point, for positive values. */
const halfFloat = x => { if (x < 6.2e-5) return 0; const e = Math.floor(Math.log2(x)); return (e + 15) << 10 | Math.min(1023, Math.round((x / 2 ** e - 1) * 1024)) }
const step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }

/**
 * What the metals reflect. Photographers light polished metal with big white panels and black cards between them:
 * that gives it light and dark bands. The shared studio is all sky, which makes metal look flat. Nothing is downloaded.
 */
const made = {}
export function panels(tint = [1, 1, 1], key = tint.join()) {
  if (made[key]) return made[key]
  const w = 512, h = 256, data = new Uint16Array(w * h * 4)
  // x, y, z: where the panel hangs; wide, high: half its size; power and colour.
  const lamps = [[-0.62, 0.62, 0.62, 0.36, 0.3, 9, [1, 0.95, 0.86]], [0.95, 0.28, 0.42, 0.16, 0.62, 5.5, [1, 1, 1]], [0.05, 1, 0.1, 0.9, 0.16, 4, [1, 0.98, 0.94]], [-1, 0.05, 0.15, 0.14, 0.6, 4.5, [0.93, 0.97, 1]], [0.3, -0.5, 0.9, 0.5, 0.07, 1.6, [0.75, 0.9, 1]], [0.32, 0.34, 0.95, 0.07, 0.3, 2.6, [1, 1, 1]]]
    .map(([x, y, z, wide, high, power, tint]) => { const n = new T.Vector3(x, y, z).normalize(), right = new T.Vector3(0, 1, 0).cross(n).normalize(), up = n.clone().cross(right); return { n, right, up, wide, high, power, tint } })
  const cards = [[-0.05, 0.42, 0.9, 0.1, 0.5], [0.72, 0.2, 0.7, 0.12, 0.7], [-0.92, 0.35, 0.45, 0.1, 0.5], [0.6, 0.85, 0.3, 0.13, 0.4]].map(([x, y, z, wide, high]) => { const n = new T.Vector3(x, y, z).normalize(), right = new T.Vector3(0, 1, 0).cross(n).normalize(), up = n.clone().cross(right); return { n, right, up, wide, high } })
  const d = new T.Vector3(), cover = (p, soft) => { const f = d.dot(p.n); if (f < 0.1) return 0; return step(p.wide + soft, p.wide - soft, Math.abs(d.dot(p.right) / f)) * step(p.high + soft, p.high - soft, Math.abs(d.dot(p.up) / f)) }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const lat = ((j + 0.5) / h - 0.5) * Math.PI, lon = ((i + 0.5) / w - 0.5) * Math.PI * 2; d.set(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon))
    const y = d.y, c = y > 0 ? [mix(0.5, 0.95, step(0, 0.9, y)), mix(0.62, 1, step(0, 0.9, y)), mix(0.72, 1.05, step(0, 0.9, y))] : [mix(0.34, 0.1, step(0, 0.7, -y)), mix(0.42, 0.2, step(0, 0.7, -y)), mix(0.52, 0.32, step(0, 0.7, -y))]
    const dark = Math.max(...cards.map(p => cover(p, 0.05))); for (let k = 0; k < 3; k++) c[k] *= 1 - dark * 0.9
    for (const p of lamps) { const on = cover(p, 0.03); for (let k = 0; k < 3; k++) c[k] = mix(c[k], p.power * p.tint[k], on) }
    const o = (j * w + i) * 4; for (let k = 0; k < 3; k++) data[o + k] = halfFloat(c[k] * tint[k]); data[o + 3] = 15360
  }
  const map = made[key] = new T.Texture({ data, width: w, height: h }); Object.assign(map, { isDataTexture: true, mapping: 303, type: 1016, format: 1023, flipY: false, generateMipmaps: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, colorSpace: T.LinearSRGBColorSpace, needsUpdate: true })
  return map
}

/** The paints. `night` darkens the reflections of all of them. */
export function paints() {
  const sky = panels(), warm = panels([1.55, 1.2, 0.86]), all = []
  const keep = (m, power = 1) => { m.envMap ??= sky; m.envMapIntensity = power; all.push([m, power]); return m }
  const gloss = (colour, more, power = 0.62) => keep(new T.MeshPhysicalMaterial({ color: colour, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.07, ...more }), power)
  const shiny = (colour, more, power = 1) => keep(new T.MeshStandardMaterial({ color: colour, metalness: 1, roughness: 0.2, ...more }), power)
  const brass = more => shiny('#ffc263', { envMap: warm, roughness: 0.18, ...more })
  return {
    keep, gloss, shiny, brass,
    baked: { Glow: keep(new T.MeshStandardMaterial({ color: '#ffd9a0', roughness: 0.7, vertexColors: true, emissive: '#ff9d3c', emissiveIntensity: 0.32 }), 0.5), Enamel: gloss('#fbf6ec', { vertexColors: true }), Orange: gloss('#ff5c08', { vertexColors: true, roughness: 0.3 }), Navy: gloss('#12355a', { vertexColors: true }), Brass: brass({ vertexColors: true }), Steel: shiny('#e8eef4', { vertexColors: true, roughness: 0.15 }) },
    night(on) { for (const [m, power] of all) m.envMapIntensity = power * (on ? 0.42 : 1) }
  }
}

export const turned = (profile, n = 32) => new T.LatheGeometry(profile.map(p => new T.Vector2(...p)), n)
export const write = (c, words, x, y, px, room, colour) => { c.fillStyle = colour; do c.font = `600 ${px}px Outfit, sans-serif`; while (c.measureText(words).width > room && (px -= 2) > 12); c.fillText(words, x, y) }

/** A soft dark patch where something heavy stands on the floor. */
export function patch(w, d, power = 0.62) {
  const art = sign(256, 256, (c, s) => { const g = c.createRadialGradient(s / 2, s / 2, s * 0.24, s / 2, s / 2, s / 2); g.addColorStop(0, `rgba(4,38,66,${power})`); g.addColorStop(0.5, `rgba(4,38,66,${power * 0.42})`); g.addColorStop(1, 'rgba(4,38,66,0)'); c.fillStyle = g; c.fillRect(0, 0, s, s) }); art.paint()
  const m = new T.Mesh(new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: art.texture, transparent: true, depthWrite: false, toneMapped: false })); m.position.y = 0.008; m.renderOrder = -1
  return m
}

/** Loads a packed model: the browser unpacks it, so that the download is half the size. */
export async function packed(name) {
  const file = await fetch(`/3d/models/${name}.glb.gz`)
  if (!file.ok) throw Error(`${name}: ${file.status}`)
  const bytes = await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  return (await new T.GLTFLoader().parseAsync(bytes, '')).scene
}

export const marbleShape = r => new T.SphereGeometry(r, 20, 14)
export const marbleColours = { ahead: new T.Color(colours.orange), behind: new T.Color('#f7fbff'), same: new T.Color('#5f86a8') }
