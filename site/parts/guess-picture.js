// The picture to share: a photo of the coin towers from the scene, with the score above it. Made in the browser, sent nowhere.
export async function picture(world, stage, { title, rank, against }, marks) {
  await document.fonts?.ready
  const size = 1080, out = document.createElement('canvas'), c = out.getContext('2d'); out.width = out.height = size
  const sky = c.createRadialGradient(size * 0.6, size * 0.6, 40, size * 0.6, size * 0.6, size * 0.8); sky.addColorStop(0, '#b4e2f9'); sky.addColorStop(1, '#62bdec'); c.fillStyle = sky; c.fillRect(0, 0, size, size)
  const words = (text, y, px, colour = '#10223a') => { c.fillStyle = colour; c.textAlign = 'center'; do c.font = `600 ${px}px Outfit, sans-serif`; while (c.measureText(text).width > size - 110 && (px -= 2) > 20); c.fillText(text, size / 2, y) }
  words(title, 196, 184); words(rank, 288, 76)
  marks.forEach((right, i) => { const x = size / 2 + (i - (marks.length - 1) / 2) * 62; c.beginPath(); c.arc(x, 350, 21, 0, 7); c.fillStyle = right ? '#ff6a13' : 'transparent'; c.fill(); c.lineWidth = 6; c.strokeStyle = '#10223a'; c.stroke() })
  // The scene can only be copied in the same moment in which it was drawn.
  if (world) await new Promise(done => requestAnimationFrame(() => {
    const b = stage.getBoundingClientRect(), k = world.width / world.clientWidth, w = Math.min(b.width, b.height * 1.72, world.clientWidth), x = b.left + (b.width - w) / 2, top = Math.max(0, b.top), h = Math.min(b.bottom + 14, innerHeight) - top, scale = Math.min((size - 20) / w, 545 / h)
    if (h > 40) {
      const photo = document.createElement('canvas'), p = photo.getContext('2d'); photo.width = w * scale; photo.height = h * scale; p.drawImage(world, x * k, top * k, w * k, h * k, 0, 0, photo.width, photo.height)
      // The floor's shadow fades out at the sides, and the light on the floor above and below, so that the photo has no edge.
      const fade = p.createLinearGradient(0, 0, photo.width, 0); fade.addColorStop(0, 'transparent'); fade.addColorStop(0.05, '#000'); fade.addColorStop(0.95, '#000'); fade.addColorStop(1, 'transparent'); p.globalCompositeOperation = 'destination-in'; p.fillStyle = fade; p.fillRect(0, 0, photo.width, photo.height)
      const down = p.createLinearGradient(0, 0, 0, photo.height); down.addColorStop(0, 'transparent'); down.addColorStop(0.04, '#000'); down.addColorStop(0.87, '#000'); down.addColorStop(1, 'transparent'); p.fillStyle = down; p.fillRect(0, 0, photo.width, photo.height)
      c.drawImage(photo, (size - photo.width) / 2, 946 - photo.height)
    }
    done()
  }))
  words(against, 988, 38); words(`Real strategy or coin flips?  ${location.host}`, 1042, 34)
  const blob = await new Promise(done => out.toBlob(done, 'image/png')); return new File([blob], 'skill-or-luck.png', { type: 'image/png' })
}
