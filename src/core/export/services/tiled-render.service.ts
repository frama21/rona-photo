import { sourceRegionForTile } from "@/core/export/helpers/tile-geometry.helper"
import type { TileRect, TileSpec } from "@/core/render/types/tile.types"
import type { TileRenderer, TiledRenderJob } from "@/core/export/types/tiled-render.types"

/** Thrown when a tile cannot be rendered on any remaining backend. */
export class TileRenderError extends Error {
  constructor(readonly tile: TileRect) {
    super("export-render")
    this.name = "TileRenderError"
  }
}

/**
 * A tile widened by the halo, clamped to the output, with even origin and size so the half-resolution blur grid
 * lines up with the whole frame's.
 * @param tile - The tile in output pixels.
 * @param halo - Halo width.
 * @param width - Output width.
 * @param height - Output height.
 * @returns The padded rectangle.
 */
export function padTile(tile: TileRect, halo: number, width: number, height: number): TileRect {
  const x0 = Math.max(0, (tile.x - halo) & ~1)
  const y0 = Math.max(0, (tile.y - halo) & ~1)
  // Even size too (unless clamped at the frame edge), so the half-resolution target is exactly half.
  const x1 = Math.min(width, (tile.x + tile.width + halo + 1) & ~1)
  const y1 = Math.min(height, (tile.y + tile.height + halo + 1) & ~1)
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }
}

/**
 * Halves a tile along its longer side.
 * @param tile - The tile.
 * @returns Its two halves.
 */
function splitTile(tile: TileRect): [TileRect, TileRect] {
  if (tile.width >= tile.height) {
    const a = Math.ceil(tile.width / 2)
    return [
      { ...tile, width: a },
      { ...tile, x: tile.x + a, width: tile.width - a }
    ]
  }
  const a = Math.ceil(tile.height / 2)
  return [
    { ...tile, height: a },
    { ...tile, y: tile.y + a, height: tile.height - a }
  ]
}

/**
 * Renders a photo band by band: each band (full output width × `bandHeight` rows) is rendered as tiles with a halo,
 * each tile uploads only the source region it maps to, and the halo is cropped away before the tile is copied into
 * the band. The band buffer and tile buffers are reused; only one band exists at a time.
 * @param job - The photo and its parameters.
 * @param first - The renderer to start with.
 * @returns The renderer that finished the photo (it may have changed after a context loss).
 */
export async function renderTiled(job: TiledRenderJob, first: TileRenderer): Promise<TileRenderer> {
  const { outputWidth: W, outputHeight: H, bandHeight, tileSize, bitDepth } = job
  const band = bitDepth === 16 ? new Uint16Array(W * bandHeight * 4) : new Uint8Array(W * bandHeight * 4)
  let renderer = first

  /**
   * Renders one tile into the band, splitting it when its source region would exceed the texture limit.
   * @param tile - The tile in output pixels.
   * @param bandY - The band's first output row.
   */
  const renderInto = async (tile: TileRect, bandY: number): Promise<void> => {
    const padded = padTile(tile, job.haloPx, W, H)
    const region = sourceRegionForTile(
      padded,
      W,
      H,
      job.cache.width,
      job.cache.height,
      job.settings,
      renderer.backend === "webgl2"
    )
    if (
      (region.width > job.maxTextureSize || region.height > job.maxTextureSize) &&
      tile.width + tile.height > 2
    ) {
      // A strongly rotated or zoomed-out tile maps to more source than one texture holds: halve it.
      const [head, tail] = splitTile(tile)
      await renderInto(head, bandY)
      await renderInto(tail, bandY)
      return
    }
    const spec: TileSpec = {
      outputWidth: W,
      outputHeight: H,
      rect: padded,
      sourceWidth: job.cache.width,
      sourceHeight: job.cache.height,
      sourceRegion: region
    }
    const pixels = await job.cache.readRegion(region)
    let out: Uint8Array | Uint16Array | null = null
    // Try, then once more on a recreated context, then on the next backend (recover decides which).
    for (let attempt = 0; attempt < 3 && !out; attempt++) {
      try {
        renderer.setSource(pixels, region)
        renderer.resize(padded.width, padded.height)
        renderer.renderTile(job.settings, job.masks, job.grainSeed, spec)
        out = await renderer.readTile(bitDepth)
      } catch {
        out = null
      }
      if (!out && attempt < 2) {
        const next = await job.recover(renderer)
        if (!next) throw new TileRenderError(tile)
        renderer = next
      }
    }
    if (!out) throw new TileRenderError(tile)
    // Crop the halo: copy the tile's rows out of the padded render into the band.
    const ox = tile.x - padded.x
    const oy = tile.y - padded.y
    for (let y = 0; y < tile.height; y++) {
      const src = ((oy + y) * padded.width + ox) * 4
      band.set(out.subarray(src, src + tile.width * 4), ((tile.y - bandY + y) * W + tile.x) * 4)
    }
  }

  for (let y = 0; y < H; y += bandHeight) {
    if (job.signal?.aborted) throw job.signal.reason ?? new DOMException("Aborted", "AbortError")
    const rows = Math.min(bandHeight, H - y)
    for (let ty = y; ty < y + rows; ty += tileSize)
      for (let x = 0; x < W; x += tileSize)
        await renderInto(
          { x, y: ty, width: Math.min(tileSize, W - x), height: Math.min(tileSize, y + rows - ty) },
          y
        )
    await job.onBand(band.subarray(0, W * rows * 4), y, rows)
  }
  return renderer
}
