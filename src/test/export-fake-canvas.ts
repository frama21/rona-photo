/**
 * A software 2D canvas for export tests: pixels really move (put / get / nearest-neighbour drawImage), so a test can
 * read what the pipeline copied, scaled and blended. Text is drawn as a solid block of `fillStyle` over its box.
 */
import { vi, type Mock } from "bun:test"
import { stubGlobal } from "@/test/globals"

export class FakeImageData {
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

export interface Pixels {
  data: Uint8ClampedArray
  width: number
  height: number
}

/** An ImageBitmap stand-in that records `close()`. */
export function fakeBitmap(
  width: number,
  height: number,
  data = new Uint8ClampedArray(width * height * 4)
): Pixels & { close: Mock<() => void> } {
  return { width, height, data, close: vi.fn<() => void>() }
}

export class FakeContext {
  font = ""
  fillStyle = ""
  shadowColor = ""
  shadowBlur = 0
  globalAlpha = 1
  private dx = 0
  private dy = 0
  constructor(readonly canvas: FakeCanvas) {}

  setTransform() {
    this.dx = this.dy = 0
  }
  translate(x: number, y: number) {
    this.dx += x
    this.dy += y
  }
  private set(x: number, y: number, rgba: ArrayLike<number>) {
    const { width, height, data } = this.canvas
    if (x >= 0 && y >= 0 && x < width && y < height) data.set(rgba, (y * width + x) * 4)
  }
  private at(src: Pixels, x: number, y: number): ArrayLike<number> {
    if (x < 0 || y < 0 || x >= src.width || y >= src.height) return [0, 0, 0, 0]
    const i = (y * src.width + x) * 4
    return src.data.subarray(i, i + 4)
  }
  clearRect(x: number, y: number, w: number, h: number) {
    for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) this.set(x + c, y + r, [0, 0, 0, 0])
  }
  putImageData(img: Pixels, x: number, y: number) {
    for (let r = 0; r < img.height; r++)
      for (let c = 0; c < img.width; c++) this.set(x + c, y + r, this.at(img, c, r))
  }
  getImageData(x: number, y: number, w: number, h: number) {
    const out = new FakeImageData(w, h)
    for (let r = 0; r < h; r++)
      for (let c = 0; c < w; c++) out.data.set(this.at(this.canvas, x + c, y + r), (r * w + c) * 4)
    return out
  }
  drawImage(src: Pixels, ...a: number[]) {
    const [sx, sy, sw, sh, x, y, w, h] =
      a.length === 8 ? a : [0, 0, src.width, src.height, a[0], a[1], a[2] ?? src.width, a[3] ?? src.height]
    // Copy first: the source may be this very canvas.
    const from = { width: src.width, height: src.height, data: src.data.slice() }
    for (let r = 0; r < h; r++)
      for (let c = 0; c < w; c++)
        this.set(
          x + c + this.dx,
          y + r + this.dy,
          this.at(from, Math.floor(sx + (c * sw) / w), Math.floor(sy + (r * sh) / h))
        )
  }
  measureText(text: string) {
    return { width: text.length * (parseFontPx(this.font) / 2) }
  }
  fillText(text: string, x: number, y: number) {
    const [r, g, b, a = 1] = (this.fillStyle.match(/[\d.]+/g) ?? []).map(Number)
    const size = parseFontPx(this.font)
    const x0 = Math.round(x + this.dx)
    const y0 = Math.round(y - size + this.dy)
    for (let row = 0; row < size; row++)
      for (let col = 0; col < this.measureText(text).width; col++)
        this.set(x0 + col, y0 + row, [r, g, b, Math.round(a * this.globalAlpha * 255)])
  }
}

const parseFontPx = (font: string): number => Number(/(\d+)px/.exec(font)?.[1] ?? 0)

export class FakeCanvas {
  private w: number
  private h: number
  data: Uint8ClampedArray
  private readonly ctx = new FakeContext(this)
  constructor(width: number, height: number) {
    this.w = width
    this.h = height
    this.data = new Uint8ClampedArray(width * height * 4)
  }
  get width() {
    return this.w
  }
  set width(v: number) {
    this.w = v
    this.data = new Uint8ClampedArray(this.w * this.h * 4)
  }
  get height() {
    return this.h
  }
  set height(v: number) {
    this.h = v
    this.data = new Uint8ClampedArray(this.w * this.h * 4)
  }
  getContext(type: string): unknown {
    return type === "2d" ? this.ctx : null
  }
}

/** Installs `OffscreenCanvas`, `ImageData` and `createImageBitmap`. Undo with `unstubAllGlobals()`. */
export function installFakeCanvas(): void {
  stubGlobal("OffscreenCanvas", FakeCanvas)
  stubGlobal("ImageData", FakeImageData)
  stubGlobal("createImageBitmap", async (img: Pixels) => fakeBitmap(img.width, img.height, img.data.slice()))
}
