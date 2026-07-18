/** Perceptual average-hash for duplicate detection (PRD FR-CAT-002). */

/** Computes an 8×8 aHash (64 bits, 16 hex chars) from a bitmap. */
export function computePHash(source: ImageBitmap | HTMLCanvasElement | OffscreenCanvas): string {
  const size = 8
  const canvas =
    typeof OffscreenCanvas !== "undefined"
      ? new OffscreenCanvas(size, size)
      : (() => {
          const c = document.createElement("canvas")
          c.width = size
          c.height = size
          return c
        })()
  const ctx = canvas.getContext("2d", { willReadFrequently: true }) as
    CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null
  if (!ctx) return ""
  ctx.drawImage(source, 0, 0, size, size)
  const { data } = ctx.getImageData(0, 0, size, size)

  const grays = new Float32Array(size * size)
  let sum = 0
  for (let i = 0; i < size * size; i++) {
    const g = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]
    grays[i] = g
    sum += g
  }
  const avg = sum / (size * size)

  let hash = ""
  let nibble = 0
  for (let i = 0; i < size * size; i++) {
    nibble = (nibble << 1) | (grays[i] >= avg ? 1 : 0)
    if (i % 4 === 3) {
      hash += nibble.toString(16)
      nibble = 0
    }
  }
  return hash
}
