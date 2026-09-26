import type { ExportSettings } from "@/shared/entities/preset"
import { drawWatermark } from "@/core/export/helpers/export-watermark.helper"
import { convert16BitRGBAInPlace, convert8BitRGBAInPlace } from "@/core/export/helpers/color-convert.helper"

/**
 * Finishes one band before it is encoded: blends the watermark (placed in full-image coordinates, so one that
 * straddles a band boundary is drawn identically in both bands) and converts to the output colour space, in place.
 * The watermark layer is one band-sized canvas, reused.
 */
export class BandFinisher {
  private layer: OffscreenCanvas | null = null

  /**
   * @param width - Output width.
   * @param height - Output height.
   * @param settings - Export settings (watermark, colour space).
   * @param logo - Logo for an image watermark.
   */
  constructor(
    private readonly width: number,
    private readonly height: number,
    private readonly settings: ExportSettings,
    private readonly logo: Blob | null
  ) {}

  /**
   * Watermarks and colour-converts a band in place.
   * @param rows - RGBA band (8- or 16-bit).
   * @param y - First output row of the band.
   * @param count - Rows in the band.
   */
  async finish(rows: Uint8Array | Uint16Array, y: number, count: number): Promise<void> {
    if (this.settings.watermark.enabled) await this.watermark(rows, y, count)
    if (rows instanceof Uint16Array) convert16BitRGBAInPlace(rows, this.settings.colorSpace)
    else
      convert8BitRGBAInPlace(
        new Uint8ClampedArray(rows.buffer, rows.byteOffset, rows.byteLength),
        this.settings.colorSpace
      )
  }

  /**
   * Draws the watermark for this band on a transparent layer and blends it over the band's pixels.
   * @param rows - RGBA band.
   * @param y - First output row.
   * @param count - Rows.
   */
  private async watermark(rows: Uint8Array | Uint16Array, y: number, count: number): Promise<void> {
    const W = this.width
    if (!this.layer) this.layer = new OffscreenCanvas(W, count)
    if (this.layer.height !== count) this.layer.height = count
    const ctx = this.layer.getContext("2d", { alpha: true, willReadFrequently: true })!
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, W, count)
    ctx.translate(0, -y)
    await drawWatermark(ctx, W, this.height, this.settings, this.logo)
    const wm = ctx.getImageData(0, 0, W, count).data
    const max = rows instanceof Uint16Array ? 65535 : 255
    for (let i = 0; i < wm.length; i += 4) {
      const a = wm[i + 3] / 255
      if (a === 0) continue
      for (let c = 0; c < 3; c++) rows[i + c] = Math.round(rows[i + c] * (1 - a) + (wm[i + c] / 255) * max * a)
    }
  }

  /** Frees the layer canvas. */
  dispose(): void {
    if (this.layer) this.layer.width = this.layer.height = 0
    this.layer = null
  }
}
