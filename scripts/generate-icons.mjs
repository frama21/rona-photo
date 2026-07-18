// Generates public/icon-192.png and public/icon-512.png without any dependency:
// draws the LUMEN aperture mark into an RGBA buffer and encodes it as PNG via zlib.
import { deflateSync } from "node:zlib"
import { writeFileSync, mkdirSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")

function crc32(buf) {
  let c,
    table = []
  for (let n = 0; n < 256; n++) {
    c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  let crc = 0xffffffff
  for (let i = 0; i < buf.length; i++) crc = table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type, "ascii"), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([len, body, crc])
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // color type RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0 // no filter
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4)
  }
  return Buffer.concat([
    sig,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0))
  ])
}

function drawIcon(size) {
  const buf = Buffer.alloc(size * size * 4)
  const cx = size / 2
  const cy = size / 2
  const R = size * 0.5
  const rOuter = size * 0.34
  const rInner = size * 0.155
  const cornerR = size * 0.22
  const blades = 6

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      const dx = x - cx
      const dy = y - cy
      const d = Math.hypot(dx, dy)

      // Rounded-square dark background
      const ax = Math.abs(dx) - (R - cornerR)
      const ay = Math.abs(dy) - (R - cornerR)
      const outside = Math.hypot(Math.max(ax, 0), Math.max(ay, 0)) + Math.min(Math.max(ax, ay), 0) - cornerR
      if (outside > 0) {
        buf[i + 3] = 0
        continue
      }
      // background: near-black with subtle vertical gradient
      let r = 15 + (y / size) * 8
      let g = 15 + (y / size) * 8
      let b = 17 + (y / size) * 10

      // Aperture ring (light)
      const ringW = size * 0.045
      const ringD = Math.abs(d - rOuter)
      if (ringD < ringW) {
        const t = 1 - ringD / ringW
        const glow = 250 * Math.min(1, t * 1.4)
        r = Math.max(r, glow)
        g = Math.max(g, glow)
        b = Math.max(b, glow)
      }
      // Aperture blades: rotating segments between inner and outer radius
      if (d > rInner && d < rOuter - ringW * 0.6) {
        const angle = Math.atan2(dy, dx)
        const seg = ((angle / (Math.PI * 2)) * blades + blades) % 1
        const bladeEdge = Math.abs(seg - 0.5)
        const norm = (d - rInner) / (rOuter - rInner)
        if (bladeEdge > 0.42 - norm * 0.18) {
          const glow = 235
          r = Math.max(r, glow * 0.92)
          g = Math.max(g, glow * 0.94)
          b = Math.max(b, glow)
        }
      }
      // Bright center dot
      if (d < rInner * 0.55) {
        const t = 1 - d / (rInner * 0.55)
        const glow = 255 * Math.min(1, 0.75 + t * 0.3)
        r = Math.max(r, glow)
        g = Math.max(g, glow)
        b = Math.max(b, glow)
      }
      buf[i] = Math.min(255, r)
      buf[i + 1] = Math.min(255, g)
      buf[i + 2] = Math.min(255, b)
      buf[i + 3] = 255
    }
  }
  return buf
}

mkdirSync(join(root, "public"), { recursive: true })
for (const size of [192, 512]) {
  const png = encodePNG(size, size, drawIcon(size))
  writeFileSync(join(root, "public", `icon-${size}.png`), png)
  console.log(`public/icon-${size}.png (${png.length} bytes)`)
}
