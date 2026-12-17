import type { LinearImage } from "@/core/color/types"

export type AnyCanvas = HTMLCanvasElement | OffscreenCanvas

export interface RenderRecordOptions {
  /** false while the crop tool is active, so the viewer shows the uncropped frame. */
  applyCrop?: boolean
  /** Render the pre-edit image (Before/After). */
  showOriginal?: boolean
  /** Mask id to tint with the red overlay, or null. */
  maskOverlayId?: string | null
  /**
   * Cap the output's long edge (thumbnails render small and fast). The crop
   * geometry is normalized, so a smaller canvas is a correct smaller render.
   */
  maxDim?: number
  /** Extra sharpening added for output (export only). */
  sharpenBoost?: number
  /** PV2 RAW: the linear image to render on the GPU (the bitmap is then only its size and CPU fallback). */
  linear?: LinearImage | null
  /** The project whose LUT and AI mask files the render reads; none, and both are left out. */
  projectId?: string | null
}
