/**
 * Full-resolution zoom tiles for Develop (ADR-0051), worker side. One session holds the photo's full-resolution linear
 * source in the export's tile cache while the photo is open, and renders viewport tiles with the export's own parts:
 * `padTile`, `sourceRegionForTile`, the halo of ADR-0026 / ADR-0049 and the tile renderer. The same settings, masks and
 * detail scale as an export at that output size give the same pixels.
 */
import { deepClone } from "@/core/helpers"
import { resolveExportProfile } from "@/core/export/helpers/export-profile.helpers"
import { sourceRegionForTile } from "@/core/export/helpers/tile-region.helpers"
import { onlyAddsSpots, zoomHaloPx } from "@/core/export/helpers/zoom-plan.helpers"
import { detectExportCapabilities } from "./export-capabilities.service"
import { backendsFor } from "./export-photo.service"
import { decodeIntoCache } from "./source-decode.service"
import { bakeRetouchIntoCache } from "./retouch-bake.service"
import { createTileRenderer } from "./tile-renderer.service"
import { padTile } from "./tiled-render.service"
import type { DecodedSource } from "@/core/export/types/export-job.types"
import type { ExportProfile } from "@/core/export/types/export-profile.types"
import type { TileRenderer } from "@/core/export/types/tiled-render.types"
import type { TileRect, TileSpec } from "@/core/render/types/tile.types"
import type { RetouchSpot } from "@/shared/entities/edit-settings"
import type { ZoomOpenJob, ZoomOpened, ZoomSetup, ZoomTileRequest } from "@/core/export/types/zoom-tiles.types"

/** A photo open for zoom: its source cache and a tile renderer. */
export class ZoomSession {
  private renderer: TileRenderer | null = null
  private baked: RetouchSpot[] = []
  private bitmaps: ImageBitmap[]

  private constructor(
    private readonly open: ZoomOpenJob,
    private readonly profile: ExportProfile,
    private source: DecodedSource,
    private setup: ZoomSetup
  ) {
    this.bitmaps = setup.aiMaskBitmaps.map(m => m.bitmap)
  }

  /** @returns Source width. */
  get width(): number {
    return this.source.cache.width
  }

  /** @returns Source height. */
  get height(): number {
    return this.source.cache.height
  }

  /**
   * Decodes the photo into the cache and starts a GPU renderer.
   * @param open - The photo.
   * @returns The session, or why there is none (no GPU renderer in the worker, decode or storage failure).
   */
  static async start(open: ZoomOpenJob): Promise<{ session: ZoomSession } | Extract<ZoomOpened, { ok: false }>> {
    const profile = resolveExportProfile(await detectExportCapabilities(open.hints))
    if (backendsFor(profile, open.gpuBackend).every(b => b === "cpu")) return { ok: false, reason: "unavailable" }
    let source: DecodedSource
    try {
      source = await decodeIntoCache({ jobId: `zoom-${crypto.randomUUID()}`, ...open }, profile.memoryBudgetBytes)
    } catch (err) {
      return { ok: false, reason: (err as Error).name === "ExportStorageError" ? "storage" : "decode" }
    }
    const session = new ZoomSession(open, profile, source, open.setup)
    try {
      await bakeRetouchIntoCache(source.cache, open.retouch, source.color)
      session.baked = deepClone(open.retouch)
    } catch {
      await session.dispose()
      return { ok: false, reason: "decode" }
    }
    await session.createRenderer().catch(() => undefined)
    if (!session.renderer) {
      await session.dispose()
      return { ok: false, reason: "unavailable" }
    }
    return { session }
  }

  /** Starts the first GPU backend that works with the current LUT and AI masks. */
  private async createRenderer(): Promise<void> {
    this.renderer?.dispose()
    this.renderer = null
    const setup = {
      sourceKind: this.source.kind,
      color: this.source.color,
      lut: this.setup.lut,
      aiMaskBitmaps: this.setup.aiMaskBitmaps
    }
    const detail = {
      outputSharpen: 0, // Develop shows no output sharpening; the export's is its own term
      fullLongEdge: Math.max(this.open.sourceWidth, this.open.sourceHeight) || undefined
    }
    for (const backend of backendsFor(this.profile, this.open.gpuBackend)) {
      if (backend === "cpu") continue
      this.renderer = await createTileRenderer(backend, setup, detail)
      if (this.renderer) return
    }
  }

  /**
   * Renders the tiles of one request, one at a time, and hands each over as soon as it is ready.
   * @param req - The tiles and the state to render them with.
   * @param onTile - Called with each finished tile (the bitmap is transferred to the caller).
   * @param signal - Stops after the tile in progress.
   */
  async render(
    req: ZoomTileRequest,
    onTile: (rect: TileRect, bitmap: ImageBitmap) => void,
    signal: AbortSignal
  ): Promise<void> {
    // A new setup is applied even when the request was cancelled: the viewer counts it as delivered.
    if (req.setup) {
      this.closeBitmaps()
      this.setup = req.setup
      this.bitmaps = req.setup.aiMaskBitmaps.map(m => m.bitmap)
      await this.createRenderer()
    }
    if (signal.aborted) return
    const wanted = req.settings.retouch
    if (!onlyAddsSpots(this.baked, wanted)) await this.reopen()
    if (this.baked.length < wanted.length) {
      await bakeRetouchIntoCache(this.source.cache, wanted.slice(this.baked.length), this.source.color)
      this.baked = deepClone(wanted)
    }
    const { cache } = this.source
    const W = req.outputWidth
    const H = req.outputHeight
    const halo = zoomHaloPx(
      req.settings,
      { width: W, height: H },
      { width: cache.width, height: cache.height },
      Math.max(this.open.sourceWidth, this.open.sourceHeight) || undefined
    )
    for (const tile of req.tiles) {
      if (signal.aborted) return
      const bitmap = await this.renderOne(req, tile, halo)
      if (bitmap) onTile(tile, bitmap)
    }
  }

  /**
   * Renders one tile with its halo and crops the halo away. A lost context gets one new renderer before the tile is
   * given up (the viewer then keeps showing the preview there).
   * @param req - The request.
   * @param tile - The tile in output pixels.
   * @param halo - Halo width.
   * @returns The tile, or null.
   */
  private async renderOne(req: ZoomTileRequest, tile: TileRect, halo: number): Promise<ImageBitmap | null> {
    const { cache } = this.source
    const W = req.outputWidth
    const H = req.outputHeight
    const padded = padTile(tile, halo, W, H)
    for (let attempt = 0; attempt < 2; attempt++) {
      const renderer = this.renderer
      if (!renderer) return null
      const region = sourceRegionForTile(
        padded,
        W,
        H,
        cache.width,
        cache.height,
        req.settings,
        renderer.backend === "webgl2"
      )
      if (region.width > this.profile.maxTextureSize || region.height > this.profile.maxTextureSize) return null
      const spec: TileSpec = {
        outputWidth: W,
        outputHeight: H,
        rect: padded,
        sourceWidth: cache.width,
        sourceHeight: cache.height,
        sourceRegion: region
      }
      try {
        renderer.setSource(await cache.readRegion(region), region)
        renderer.resize(padded.width, padded.height)
        renderer.renderTile(req.settings, req.masks, req.grainSeed, spec)
        const rows = (await renderer.readTile(8)) as Uint8Array | null
        if (rows) return await cropToBitmap(rows, padded, tile)
      } catch {
        // Fall through to a new renderer.
      }
      await this.createRenderer()
    }
    return null
  }

  /** Re-decodes the source (retouch spots changed other than by adding) and bakes the current spots. */
  private async reopen(): Promise<void> {
    await this.source.cache.dispose()
    this.source = await decodeIntoCache(
      { jobId: `zoom-${crypto.randomUUID()}`, ...this.open },
      this.profile.memoryBudgetBytes
    )
    this.baked = []
  }

  /** Closes the AI-mask bitmaps this session owns. */
  private closeBitmaps(): void {
    for (const bitmap of this.bitmaps) bitmap.close()
    this.bitmaps = []
  }

  /** Frees the renderer, the AI-mask bitmaps and the source cache. */
  async dispose(): Promise<void> {
    this.renderer?.dispose()
    this.renderer = null
    this.closeBitmaps()
    await this.source.cache.dispose()
  }
}

/**
 * Copies a tile out of its padded render (dropping the halo) into a bitmap.
 * @param rows - Top-down RGBA of the padded tile.
 * @param padded - The padded tile.
 * @param tile - The tile inside it.
 * @returns The tile's bitmap.
 */
async function cropToBitmap(rows: Uint8Array, padded: TileRect, tile: TileRect): Promise<ImageBitmap> {
  const out = new Uint8ClampedArray(tile.width * tile.height * 4)
  const ox = tile.x - padded.x
  const oy = tile.y - padded.y
  for (let y = 0; y < tile.height; y++) {
    const src = ((oy + y) * padded.width + ox) * 4
    out.set(rows.subarray(src, src + tile.width * 4), y * tile.width * 4)
  }
  return createImageBitmap(new ImageData(out, tile.width, tile.height))
}
