/**
 * An OffscreenCanvas with real RGBA pixels, enough for the AI pixel pipelines: nearest-neighbour `drawImage` (all three
 * forms) with `globalAlpha`, and image data in and out. No colour management and no premultiplied alpha.
 */
export class PixelCanvas {
  data: Uint8ClampedArray
  private ctx: ReturnType<typeof context> | null = null
  constructor(
    public width: number,
    public height: number
  ) {
    this.data = new Uint8ClampedArray(width * height * 4)
  }
  getContext() {
    return (this.ctx ??= context(this))
  }
  /** One pixel as [r, g, b, a]. */
  at(x: number, y: number): number[] {
    return Array.from(this.data.slice((y * this.width + x) * 4, (y * this.width + x) * 4 + 4))
  }
  /** A canvas painted with `paint`, opaque. */
  static of(width: number, height: number, paint: (x: number, y: number) => number[]): PixelCanvas {
    const c = new PixelCanvas(width, height)
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) c.data.set([...paint(x, y), 255], (y * width + x) * 4)
    return c
  }
}

function context(canvas: PixelCanvas) {
  const ctx = {
    globalAlpha: 1,
    imageSmoothingEnabled: false,
    imageSmoothingQuality: "low",
    drawImage(src: PixelCanvas, ...a: number[]) {
      const [sx, sy, sw, sh] = a.length === 8 ? a : [0, 0, src.width, src.height]
      const [dx, dy, dw = src.width, dh = src.height] = a.length === 8 ? a.slice(4) : a
      for (let y = 0; y < dh; y++)
        for (let x = 0; x < dw; x++) {
          const from = (sy + Math.floor((y * sh) / dh)) * src.width + sx + Math.floor((x * sw) / dw)
          const to = (dy + y) * canvas.width + dx + x
          if (dx + x >= canvas.width || dy + y >= canvas.height) continue
          for (let k = 0; k < 4; k++)
            canvas.data[to * 4 + k] =
              ctx.globalAlpha * src.data[from * 4 + k] + (1 - ctx.globalAlpha) * canvas.data[to * 4 + k]
        }
    },
    getImageData(x: number, y: number, w: number, h: number) {
      const data = new Uint8ClampedArray(w * h * 4)
      for (let row = 0; row < h; row++) {
        const start = ((y + row) * canvas.width + x) * 4
        data.set(canvas.data.subarray(start, start + w * 4), row * w * 4)
      }
      return { data, width: w, height: h }
    },
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    putImageData(img: { data: Uint8ClampedArray }) {
      canvas.data.set(img.data)
    }
  }
  return ctx
}
