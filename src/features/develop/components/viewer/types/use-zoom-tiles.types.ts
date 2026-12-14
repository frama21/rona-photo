import type { RefObject } from "react"
import type { ImageRecord } from "@/shared/entities/image-record"
import type { PipelineState } from "@/features/develop/types"
import type { ViewerGeometry } from "./use-viewer-geometry.types"

/** What the zoom-tiles hook needs from the viewer. */
export interface UseZoomTilesInput {
  image: ImageRecord
  pipeline: Pick<PipelineState, "gpuAvailable" | "activeBackend">
  geometry: Pick<ViewerGeometry, "hasOutput" | "displayScale" | "dispW" | "dispH" | "containerW" | "containerH">
  /** The normal canvas shows something the tiles do not (before/after, crop, mask overlay): keep the tiles hidden. */
  suppressed: boolean
}

/** What the viewer draws from the zoom-tiles hook. */
export interface ZoomTilesView {
  /** The overlay canvas, drawn by the hook. */
  overlayRef: RefObject<HTMLCanvasElement | null>
  /** Where the overlay sits inside the frame, in CSS pixels (the visible part of it). */
  box: { left: number; top: number; width: number; height: number }
  /** Tiles for the current edit are on screen (the overlay fades in). */
  shown: boolean
  /** The view is zoomed past the preview and full resolution is not available: say so. */
  previewDetail: boolean
}

export type Status = "idle" | "opening" | "ready" | "failed"
