/**
 * A small software 2D canvas for render tests: real RGBA bytes behind `drawImage` (nearest neighbour, source-over),
 * `getImageData`/`putImageData`, and the radial-gradient `destination-in` mask the retouch patch uses. It stands in for
 * OffscreenCanvas and ImageBitmap, which jsdom does not have.
 */
import {} from "bun:test"
import { stubGlobal } from "@/test/globals"

export type Rgba = [number, number, number, number]

export class FakeImageData {
  readonly colorSpace = "srgb"
  readonly data: Uint8ClampedArray
  readonly width: number
  readonly height: number
  constructor(a: Uint8ClampedArray | number, b: number, c?: number) {
    if (typeof a === "number") {
      this.width = a
      this.height = b
      this.data = new Uint8ClampedArray(a * b * 4)
    } else {
      this.data = a
      this.width = b
      this.height = c ?? a.length / 4 / b
    }
  }
}

interface Gradient {
  r0: number
  r1: number
  cx: number
  cy: number
  stops: number[]
}

export class FakeCanvas {
  width: number
  height: number
  pixels: Uint8ClampedArray
  closed = 0
  private context: FakeContext | null = null

  constructor(width: number, height: number) {
    this.width = width
    this.height = height
    this.pixels = new Uint8ClampedArray(width * height * 4)
  }
  getContext(type: string): FakeContext | null {
    if (type !== "2d") return null
    return (this.context ??= new FakeContext(this))
  }
  close() {
    this.closed++
  }
  /** Sets every pixel from its coordinates. */
  paint(colour: (x: number, y: number) => Rgba): this {
    for (let y = 0; y < this.height; y++)
      for (let x = 0; x < this.width; x++) this.pixels.set(colour(x, y), (y * this.width + x) * 4)
    return this
  }
  at(x: number, y: number): Rgba {
    const i = (y * this.width + x) * 4
    return [...this.pixels.subarray(i, i + 4)] as Rgba
  }
}

export class FakeContext {
  globalAlpha = 1
  globalCompositeOperation = "source-over"
  fillStyle: Gradient | string = ""
  constructor(private readonly canvas: FakeCanvas) {}

  drawImage(source: FakeCanvas, ...n: number[]): void {
    let [sx, sy, sw, sh] = [0, 0, source.width, source.height]
    let [dx, dy, dw, dh] = [n[0], n[1], n[2] ?? source.width, n[3] ?? source.height]
    if (n.length === 8) [sx, sy, sw, sh, dx, dy, dw, dh] = n
    const { width, height, pixels } = this.canvas
    const from = source.pixels.slice() // a canvas may be drawn onto itself
    for (let y = Math.max(0, Math.round(dy)); y < Math.min(height, Math.round(dy + dh)); y++)
      for (let x = Math.max(0, Math.round(dx)); x < Math.min(width, Math.round(dx + dw)); x++) {
        const u = Math.floor(sx + ((x + 0.5 - dx) / dw) * sw)
        const v = Math.floor(sy + ((y + 0.5 - dy) / dh) * sh)
        if (u < 0 || v < 0 || u >= source.width || v >= source.height) continue
        const s = (v * source.width + u) * 4
        const d = (y * width + x) * 4
        const a = (from[s + 3] / 255) * this.globalAlpha
        for (let c = 0; c < 3; c++) pixels[d + c] = from[s + c] * a + pixels[d + c] * (1 - a)
        pixels[d + 3] = a * 255 + pixels[d + 3] * (1 - a)
      }
  }
  createImageData(w: number, h: number): FakeImageData {
    return new FakeImageData(w, h)
  }
  getImageData(x: number, y: number, w: number, h: number): FakeImageData {
    const out = new FakeImageData(w, h)
    for (let row = 0; row < h; row++)
      for (let col = 0; col < w; col++) {
        const px = x + col
        const py = y + row
        if (px < 0 || py < 0 || px >= this.canvas.width || py >= this.canvas.height) continue
        out.data.set(this.canvas.at(px, py), (row * w + col) * 4)
      }
    return out
  }
  putImageData(img: FakeImageData, x: number, y: number): void {
    for (let row = 0; row < img.height; row++)
      for (let col = 0; col < img.width; col++) {
        const px = x + col
        const py = y + row
        if (px < 0 || py < 0 || px >= this.canvas.width || py >= this.canvas.height) continue
        const s = (row * img.width + col) * 4
        this.canvas.pixels.set(img.data.subarray(s, s + 4), (py * this.canvas.width + px) * 4)
      }
  }
  createRadialGradient(cx: number, cy: number, r0: number, _x1: number, _y1: number, r1: number) {
    const gradient: Gradient & { addColorStop(at: number, colour: string): void } = {
      cx,
      cy,
      r0,
      r1,
      stops: [],
      addColorStop(_at, colour) {
        this.stops.push(Number(colour.slice(colour.lastIndexOf(",") + 1, -1)))
      }
    }
    return gradient
  }
  /** Only the `destination-in` alpha mask is modelled. */
  fillRect(): void {
    if (this.globalCompositeOperation !== "destination-in") throw new Error("fillRect: only destination-in")
    const g = this.fillStyle as Gradient
    for (let y = 0; y < this.canvas.height; y++)
      for (let x = 0; x < this.canvas.width; x++) {
        const d = Math.hypot(x + 0.5 - g.cx, y + 0.5 - g.cy)
        const t = Math.min(1, Math.max(0, (d - g.r0) / (g.r1 - g.r0)))
        this.canvas.pixels[(y * this.canvas.width + x) * 4 + 3] *= g.stops[0] + (g.stops[1] - g.stops[0]) * t
      }
  }
}

/** Makes `OffscreenCanvas` and `ImageData` exist. Returns every canvas the code under test creates. */
export function stubCanvas(): FakeCanvas[] {
  const made: FakeCanvas[] = []
  stubGlobal(
    "OffscreenCanvas",
    class extends FakeCanvas {
      constructor(width: number, height: number) {
        super(width, height)
        made.push(this)
      }
    }
  )
  stubGlobal("ImageData", FakeImageData)
  return made
}
