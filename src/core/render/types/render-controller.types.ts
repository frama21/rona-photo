import type { EditSettings } from "@/shared/entities/edit-settings"
import type { Mask } from "@/shared/entities/masks"
import type { ParsedLUT } from "./lut.types"
import type { HistogramData } from "./histogram.types"
import type { ResolvedBackend } from "./renderer.types"

/** Everything one frame needs, read at animation-frame time. */
export interface RenderFrame {
  settings: EditSettings
  masks: Mask[]
  /** false while the crop / guided-upright tool shows the uncropped frame. */
  applyCrop: boolean
  showOriginal: boolean
  maskOverlayId: string | null
  grainSeed: number
  /** A control is being dragged: render at reduced size (see `draftDimensions`); the final frame is not a draft. */
  draft?: boolean
  /** Long edge of the uncropped original, for the detail scale (ADR-0049); defaults to the working source's. */
  fullLongEdge?: number
}

export interface RenderControllerDeps {
  /** Resolves the 3D LUT for the current settings (null = none). */
  loadLut(settings: EditSettings): Promise<ParsedLUT | null>
  /** Loads a rasterised AI-mask bitmap by reference. */
  loadMaskBitmap(ref: string): Promise<ImageBitmap | null>
  /** Something changed asynchronously (renderer ready, mask bitmap uploaded): a new frame is due. */
  invalidate(): void
  onOutputSize(size: { width: number; height: number }): void
  onHistogram(data: HistogramData): void
  /** Renderer creation finished: `available` false means no GPU backend (CPU path). */
  onBackend(backend: ResolvedBackend | null, available: boolean): void
}
