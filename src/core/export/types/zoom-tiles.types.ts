import type { EditSettings, RetouchSpot } from "@/shared/entities/edit-settings"
import type { Mask } from "@/shared/entities/masks"
import type { ParsedLUT } from "@/core/render/types/lut.types"
import type { TileRect } from "@/core/render/types/tile.types"
import type { PhotoExportJob } from "./export-job.types"

/** What decides whether Develop may render full-resolution zoom tiles for a photo. */
export interface ZoomGateInput {
  /** Phone or tablet (touch-first or iOS). */
  touch: boolean
  /** The photo's size in pixels. */
  width: number
  height: number
  /** `navigator.deviceMemory` in GB; undefined where the browser hides it. */
  deviceMemoryGB: number | undefined
  /** A GPU renderer runs the live preview (the CPU path has no tiles). */
  gpu: boolean
}

/** Per-photo state a tile renderer needs; changes rarely, so it is sent only when it changed. */
export interface ZoomSetup {
  lut: ParsedLUT | null
  aiMaskBitmaps: Array<{ id: string; bitmap: ImageBitmap }>
}

/** Opens a zoom session: the photo's full-resolution source goes into the worker's tile cache. */
export interface ZoomOpenJob extends Pick<
  PhotoExportJob,
  "source" | "sourceName" | "sourceFormat" | "sourceWidth" | "sourceHeight" | "gpuBackend" | "hints"
> {
  imageId: string
  /** Retouch spots baked into the source (more spots later are baked on top). */
  retouch: RetouchSpot[]
  setup: ZoomSetup
}

/** The worker's answer to opening a session. */
export type ZoomOpened =
  | { ok: true; width: number; height: number; backend: string }
  | { ok: false; reason: "unavailable" | "decode" | "storage" }

/** Tiles to render at one output scale. */
export interface ZoomTileRequest {
  settings: EditSettings
  masks: Mask[]
  grainSeed: number
  /** The whole cropped frame at this scale; tile rectangles are in these pixels. */
  outputWidth: number
  outputHeight: number
  tiles: TileRect[]
  /** Present only when the LUT or AI masks changed since the last request. */
  setup?: ZoomSetup
}

/** What the viewer needs to place tiles: the output size, the visible part, and the tiles to fetch. */
export interface ZoomPlan {
  outputWidth: number
  outputHeight: number
  /** Output pixels per CSS pixel of the displayed frame. */
  tilePerCss: number
  /** The visible part of the frame in output pixels. */
  visible: TileRect
  /** Tiles covering the visible part and a margin, nearest to the view centre first. */
  tiles: TileRect[]
}

/** The viewer's geometry a plan is made from (CSS pixels). */
export interface ZoomViewport {
  dispW: number
  dispH: number
  containerW: number
  containerH: number
  panX: number
  panY: number
}
