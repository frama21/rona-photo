import type { EditSettings, PhotoMatch } from "@/shared/entities/edit-settings"
import type { Mask } from "@/shared/entities/masks"
import type { RawColor } from "@/core/color/types/raw-color.types"
import type { ParsedLUT } from "@/core/render/types/lut.types"
import type { TileRect, TileSpec } from "@/core/render/types/tile.types"
import type { ExportBackend } from "./export-profile.types"
import type { SourceTileCache } from "@/core/export/services/source-tile-cache.service"

/** Pixel format of a photo's source cache. */
export type SourceKind = "linear" | "rgba8"

/** One backend able to render export tiles. */
export interface TileRenderer {
  readonly backend: ExportBackend
  /** Whether `readTile(16)` gives true high-bit-depth pixels. */
  readonly highBitDepth: boolean
  /** Uploads the source region a tile reads (bytes as stored in the cache). */
  setSource(pixels: Uint8Array, rect: TileRect): void
  /** Resizes the render target to the tile (halo included). */
  resize(width: number, height: number): void
  renderTile(settings: EditSettings, masks: Mask[], grainSeed: number, spec: TileSpec): void
  /** Top-down RGBA of the last tile, or null when the context was lost. */
  readTile(bitDepth: 8 | 16): Promise<Uint8Array | Uint16Array | null>
  dispose(): void
}

/** What a tile renderer needs set up once per photo. */
export interface TileRendererSetup {
  sourceKind: SourceKind
  color?: RawColor
  /** The photo's camera look (ADR-0032), for a linear source drawn without float textures (the 8-bit rendering). */
  match?: PhotoMatch
  lut: ParsedLUT | null
  aiMaskBitmaps: Array<{ id: string; bitmap: ImageBitmap | OffscreenCanvas }>
}

/** One photo's tiled render: everything the band loop needs. */
export interface TiledRenderJob {
  cache: SourceTileCache
  settings: EditSettings
  masks: Mask[]
  grainSeed: number
  outputWidth: number
  outputHeight: number
  tileSize: number
  bandHeight: number
  haloPx: number
  bitDepth: 8 | 16
  maxTextureSize: number
  /** Called with each finished band (top-down rows, full output width); the buffer is reused afterwards. */
  onBand: (rows: Uint8Array | Uint16Array, y: number, rowCount: number) => Promise<void>
  /** Replaces a failed renderer (context loss): the same backend again, or the next one; null when none is left. */
  recover: (failed: TileRenderer) => Promise<TileRenderer | null>
  signal?: AbortSignal
}
