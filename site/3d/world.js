// One canvas behind the page. Each 3D scene ("station") is drawn only inside its own section of the page,
// and only while that section is on screen. The page works without any of this.
import { T, clamp, ease, metals, studio } from './kit.js'
import { createPost } from './post.js'
import { pace } from './pace.js'
import { air } from './film.js'

/**
 * A station is { group, hot?, view, update(dt, time), press?(action), hold?(...), over?(action), busy?() }.
 * bare: an action for empty space in the stage. An action with `soft` leaves up and down swipes to the page.
 * view: { look:[x,y,z], tall, wide, yaw, pitch, swing?, fov? }  `tall` x `wide` is the size that must fit into the stage.
 * The page marks the section with data-station="name" and the free area inside it with data-stage="name".
 */
export function createWorld(canvas) {
  const still = matchMedia('(prefers-reduced-motion: reduce)'), dark = matchMedia('(prefers-color-scheme: dark)')
  // Without a graphics card the scene would run at one picture a second: then the page without 3D is the better one.
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true })
  const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info')
  if (/swiftshader|llvmpipe|softpipe|basic render|software/i.test(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))) { renderer.dispose(); renderer.forceContextLoss(); throw Error('no graphics card') }
  renderer.toneMapping = T.CustomToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.setClearAlpha(0)
  renderer.info.autoReset = false
  let room = studio(renderer, dark.matches), warmRoom = studio(renderer, dark.matches, true), width = 0, height = 0, dirty = 4, last = 0, time = 0, frame = 0, calls = 0, triangles = 0, front = null
  const phone = matchMedia('(pointer: coarse)').matches || innerWidth < 700, post = createPost(renderer, phone), first = phone ? 2 : 1
  const speed = pace(first, post.last, n => { shadowSize = post.setTier(n).shadow; resize() })
  let shadowSize = post.setTier(first).shadow, ratio = 1
  const stations = new Map(), drift = { x: 0, y: 0, gx: 0, gy: 0 }, look = new T.Vector3()

  /** One warm key from the upper left, little light from the front, a cool rim from behind. */
  function light(s) {
    const night = dark.matches
    s.scene.environment = room; s.scene.environmentIntensity = night ? 0.8 : 0.48
    s.sun.color.set(night ? '#a9cbff' : '#ffe9cc'); s.sun.intensity = night ? 0.9 : 4; s.fill.intensity = night ? 0.1 : 0.1; s.rim.color.set(night ? '#8fc4ff' : '#dff1ff'); s.rim.intensity = night ? 2 : 2.6
    s.group.traverse(o => { const m = o.material; if (m?.metalness > 0.5 && !m.transparent) metals.add(m); else if (m?.isMeshStandardMaterial && !m.transparent && m.envMap) m.envMap = room })
    for (const m of metals) m.envMap = warmRoom
    s.ground.material.color.set(night ? '#020a14' : '#0b3f66'); s.ground.material.opacity = night ? 0.55 : 0.34
    const pool = s.floor3.material.uniforms; pool.pool.value.set(...(night ? [0.35, 0.62, 0.95, 0.1] : [0.97, 0.99, 1, 0.46])); pool.core.value.set(night ? '#01060d' : '#052440')
    s.night?.(night); post.practicals(s, night)
    // Printed words keep a little light of their own, so that a shadow never makes them hard to read.
    s.group.traverse(o => { const m = o.material; if (m?.emissiveMap && m.emissiveMap === m.map) m.emissiveIntensity = Math.max(m.emissiveIntensity, 0.32) })
  }
  still.addEventListener('change', () => { dirty = 4 })
  dark.addEventListener('change', () => { room.dispose(); warmRoom.dispose(); room = studio(renderer, dark.matches); warmRoom = studio(renderer, dark.matches, true); for (const s of stations.values()) light(s); dress(); dirty = 4 })

  /** A layer in front of all stations, in pixels of the page: { scene, camera, update(dt, time, info), night? }. */
  function dress() {
    if (!front) return
    front.scene.environment = room; front.scene.environmentIntensity = dark.matches ? 0.8 : 0.6
    for (const m of metals) m.envMap = warmRoom
    front.night?.(dark.matches)
  }
  async function over(layer) { front = layer; dress(); layer.update(0.016, time, { still: still.matches, width, height }); await renderer.compileAsync(layer.scene, layer.camera).catch(() => {}); layer.ready = true; dirty = 4 }

  function add(name, station) {
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(station.view.fov ?? 24, 1, 0.5, 120), { look: [x, y, z], tall, wide } = station.view, reach = Math.max(tall, wide) * 0.85
    const sun = new T.DirectionalLight('#fff3df', 2.5), fill = new T.HemisphereLight('#dff3ff', '#5aa9d6', 0.3), rim = new T.DirectionalLight('#dff1ff', 1.3)
    sun.position.set(x - 8.5, y + 9.5, z + 5.2); rim.position.set(x + 7, y + 6, z - 7); rim.target.position.set(x, y, z); sun.target.position.set(x, y - 1, z); sun.castShadow = true
    sun.shadow.mapSize.set(shadowSize, shadowSize); Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 0.5, far: 40 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 7
    const floor3 = post.floor(x, z, Math.max(tall, wide) * 0.8), ground = floor3.mesh
    scene.add(sun, sun.target, rim, rim.target, fill, ground, station.group)
    const s = Object.assign(station, { name, scene, camera, sun, rim, fill, ground, floor3, reach, section: document.querySelector(`[data-station="${name}"]`), stage: document.querySelector(`[data-stage="${name}"]`) })
    post.join(s); stations.set(name, s); light(s); dirty = 4
    if (frame) { s.cold = true; warm(s) }
    return s
  }

  /** Prepares a scene that joins later, hidden parts too, so that scrolling to it doesn't freeze. */
  async function warm(s) {
    speed.rest(90)
    const hidden = []; s.group.traverse(o => { if (!o.visible) { hidden.push(o); o.visible = true } })
    aim(s); const ready = renderer.compileAsync(s.scene, s.camera).catch(() => {})
    for (const o of hidden) o.visible = false
    await ready
    for (const o of hidden) o.visible = true
    renderer.setScissorTest(true); renderer.setScissor(0, 0, 1, 1); renderer.render(s.scene, s.camera)
    for (const o of hidden) o.visible = false
    s.cold = false; dirty = 4; speed.rest(60)
  }

  function resize() {
    width = document.documentElement.clientWidth; height = canvas.clientHeight
    ratio = post.ratio; renderer.setPixelRatio(ratio); renderer.setSize(width, height, false); post.size(width, height, ratio); dirty = 4
    for (const s of stations.values()) if (s.sun.shadow.mapSize.x > shadowSize || s.sun.shadow.mapSize.x < shadowSize) { s.sun.shadow.mapSize.set(shadowSize, shadowSize); s.sun.shadow.map?.depthTexture?.dispose(); s.sun.shadow.map?.dispose(); s.sun.shadow.map = null; s.sun.shadow.needsUpdate = true }
  }
  function aim(s) {
    const box = s.stage.getBoundingClientRect(), v = s.view, tan = Math.tan(s.camera.fov * Math.PI / 360), swing = v.swing ?? 1
    const distance = height / (2 * tan * Math.min(box.height / v.tall, box.width / v.wide)), yaw = v.yaw + drift.x * 0.16 * swing, pitch = v.pitch - drift.y * 0.06 * swing
    look.set(...v.look)
    s.camera.position.set(look.x + Math.sin(yaw) * Math.cos(pitch) * distance, look.y + Math.sin(pitch) * distance, look.z + Math.cos(yaw) * Math.cos(pitch) * distance)
    s.camera.aspect = width / height; s.camera.far = distance + 60; s.camera.near = Math.max(0.3, distance - 25); s.camera.lookAt(look)
    s.camera.setViewOffset(width, height, width / 2 - box.left - box.width / 2, height / 2 - box.top - box.height / 2, width, height)
  }

  // ---- pointer
  const ray = new T.Raycaster(), point = new T.Vector2(), inside = event => [...stations.values()].find(s => { const b = s.section.getBoundingClientRect(); return event.clientY >= b.top && event.clientY <= b.bottom })
  const pick = (s, event) => {
    if (!s?.hot?.length) return null
    point.set(event.clientX / width * 2 - 1, 1 - event.clientY / height * 2); ray.setFromCamera(point, s.camera)
    const hit = ray.intersectObjects(s.hot, false)[0]
    return hit ? { action: hit.object.userData.action, instance: hit.instanceId, point: hit.point } : null
  }
  /** Where the pointer meets a plane of the scene: for dragging. */
  const onPlane = (s, event, plane) => { point.set(event.clientX / width * 2 - 1, 1 - event.clientY / height * 2); ray.setFromCamera(point, s.camera); return ray.ray.intersectPlane(plane, new T.Vector3()) }
  let pressed = null
  /** What the pointer takes: a thing, or the empty space of the stage if the scene wants that. */
  const take = (s, event) => pick(s, event) ?? (() => { const b = s?.bare && s.stage.getBoundingClientRect(); return b && event.clientX >= b.left && event.clientX <= b.right && event.clientY >= b.top && event.clientY <= b.bottom ? { action: s.bare } : null })()
  const blocked = event => event.target.closest?.('a,button,input,label,summary,select,dialog,[data-solid]')
  addEventListener('pointermove', event => {
    if (event.pointerType !== 'touch') { drift.gx = event.clientX / width * 2 - 1; drift.gy = event.clientY / height * 2 - 1; dirty = Math.max(dirty, 2) }
    if (pressed) {
      if (event.pointerId !== pressed.id) return
      pressed.far ||= Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > 9
      if (pressed.hit.action.drag) { pressed.s.drag?.('move', pressed.hit, { event, dx: event.clientX - pressed.x, dy: event.clientY - pressed.y, onPlane: plane => onPlane(pressed.s, event, plane) }); dirty = 60 }
      return
    }
    if (event.pointerType === 'touch') return
    const s = blocked(event) ? null : inside(event), hit = pick(s, event)
    document.documentElement.style.cursor = hit ? (hit.action.drag ? 'grab' : 'pointer') : ''
    for (const x of stations.values()) x.over?.(x === s ? hit : null)
  }, { passive: true })
  addEventListener('pointerdown', event => {
    if (pressed) { if (!event.isPrimary) return; pressed.id = event.pointerId; release(event) } // a second finger waits; a lost release is made up for
    if (blocked(event) || event.button) return
    const s = inside(event), hit = take(s, event); if (!hit) return
    document.documentElement.style.userSelect = 'none'; pressed = { id: event.pointerId, s, hit, x: event.clientX, y: event.clientY, at: performance.now(), far: false }
    if (hit.action.drag) { s.drag?.('start', hit, { event, dx: 0, dy: 0, onPlane: plane => onPlane(s, event, plane) }); document.documentElement.style.cursor = 'grabbing'; event.preventDefault() }
  })
  // The page must not scroll while a finger drags something in the scene.
  document.addEventListener('touchmove', event => { if (pressed?.hit.action.drag && !pressed.hit.action.soft) event.preventDefault() }, { passive: false })
  const release = event => {
    if (!pressed || event.pointerId !== pressed.id) return
    const p = pressed; pressed = null; document.documentElement.style.cursor = document.documentElement.style.userSelect = ''; dirty = 90
    const tap = event.type === 'pointerup' && !p.far && performance.now() - p.at < 700
    if (p.hit.action.drag) p.s.drag?.('end', p.hit, { event, tap, dx: event.clientX - p.x, dy: event.clientY - p.y, onPlane: plane => onPlane(p.s, event, plane) })
    if (tap) p.s.press?.(p.hit)
  }
  addEventListener('pointerup', release); addEventListener('pointercancel', release)

  // ---- loop
  function draw(now) {
    frame = requestAnimationFrame(draw)
    // `real` keeps shows on time on slow devices; `dt` keeps springs steady.
    const real = Math.min(0.4, (now - last) / 1000 || 0.016), dt = Math.min(0.05, real), before = last; last = now
    if (document.hidden) return speed.rest()
    speed.tick(now - before)
    const seen = [...stations.values()].map(s => [s, s.section.getBoundingClientRect()]).filter(([s, b]) => !s.cold && b.bottom > 20 && b.top < height - 4)
    if (still.matches && dirty <= 0 && !seen.some(([s]) => s.busy?.())) return
    dirty--; if (!still.matches) time += dt
    drift.x = ease(drift.x, still.matches ? 0 : drift.gx, 5, dt); drift.y = ease(drift.y, still.matches ? 0 : drift.gy, 5, dt)
    renderer.info.reset(); renderer.setScissorTest(false); renderer.clear(); renderer.setScissorTest(true)
    for (const [s, b] of seen) {
      s.update(dt, time, { real, still: still.matches, box: b, height }); aim(s)
      const bottom = Math.min(height, b.bottom), from = Math.max(0, b.top)
      renderer.setScissor(0, height - bottom, width, bottom - from); renderer.setViewport(0, 0, width, height)
      const area = [height - bottom, bottom - from]; s.floor3.material.uniforms.ends.value.set((height - b.bottom) * ratio, (height - b.top) * ratio); post.before(s, area, dt, still.matches); post.shine(s, dt)
      renderer.render(s.scene, s.camera); post.after(s, area)
    }
    if (front?.ready && front.update(dt, time, { still: still.matches, width, height, real })) {
      renderer.setScissor(0, 0, width, height); renderer.setViewport(0, 0, width, height)
      air.on = air.room = 0 // this layer is measured in pixels: the near lamp of a set does not reach it
      renderer.autoClear = false; renderer.clearDepth(); renderer.render(front.scene, front.camera); renderer.autoClear = true
    }
    calls = renderer.info.render.calls; triangles = renderer.info.render.triangles
  }
  addEventListener('resize', resize); addEventListener('scroll', () => { dirty = 4 }, { passive: true })
  resize()
  return {
    add, over, still, view: name => stations.get(name)?.view, wake: (n = 90) => { dirty = n },
    async begin() { for (const s of stations.values()) { aim(s); await renderer.compileAsync(s.scene, s.camera).catch(() => {}) } last = performance.now(); if (!frame) frame = requestAnimationFrame(draw) },
    time: () => time,
    busy: name => !!stations.get(name)?.busy?.(),
    /** Where a point of a scene is on the screen. Used by the checks. */
    screen(name, x, y, z) { const v = new T.Vector3(x, y, z).project(stations.get(name).camera); return [(v.x + 1) / 2 * width, (1 - v.y) / 2 * height] },
    /** Holds one speed tier, 0 is the best. Used by the checks. */
    tier(n) { speed.hold(n) },
    info: () => ({ calls, triangles, stations: stations.size, tier: speed.at }), get front() { return front }
  }
}
