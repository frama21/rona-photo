/** What the export worker can find out about the device (all optional: unknown means "assume constrained"). */
export interface ExportCapabilities {
  deviceMemoryGB?: number
  hardwareConcurrency?: number
  /** A coarse primary pointer (phones, tablets). */
  coarsePointer?: boolean
  /** iOS / iPadOS WebKit (Safari canvas-area and per-tab memory limits apply). */
  isIOS?: boolean
  webgpu?: { maxTextureDimension2D: number; maxBufferSize: number } | null
  webgl2?: { maxTextureSize: number; maxRenderbufferSize: number } | null
  /** OffscreenCanvas with WebGL2 inside the worker. */
  workerWebgl2?: boolean
}

/** Rendering backend of an export. */
export type ExportBackend = "webgpu" | "webgl2" | "cpu"

/** The per-device parameters of the one export pipeline. */
export interface ExportProfile {
  constrained: boolean
  /** Backends to try, best first. */
  backends: ExportBackend[]
  /** Output tile edge in pixels, before the halo. */
  tileSize: number
  /** Output rows assembled and encoded per band. */
  bandHeight: number
  memoryBudgetBytes: number
  maxBitDepth: 8 | 16
  allowPng: boolean
  /** Largest texture/canvas edge any allocation may use. */
  maxTextureSize: number
  /** Largest canvas area (iOS: 16,777,216 px). */
  maxCanvasArea: number
}

/** Inputs of the memory estimate for one photo. */
export interface PreflightInput {
  outputWidth: number
  outputHeight: number
  sourceWidth: number
  sourceHeight: number
  /** Bytes per source pixel in the tile cache (8 for half-float RAW, 4 for 8-bit). */
  sourceBytesPerPixel: number
  bitDepth: 8 | 16
  haloPx: number
  /** Output-to-source scale (>1 when the export downsizes), bounds how many source tiles one output tile needs. */
  sourceScale: number
  /** Free OPFS/IDB space, when known. */
  availableStorageBytes?: number
}

/** Why a photo cannot be exported, as a stable code the UI translates. */
export type PreflightFailure = "memory" | "storage" | "texture"

/** The outcome of preflight: the parameters to use, or why it cannot run. */
export type PreflightResult =
  | {
      ok: true
      tileSize: number
      bandHeight: number
      estimate: MemoryEstimate
      storageBytes: number
    }
  | { ok: false; reason: PreflightFailure; estimate: MemoryEstimate; storageBytes: number }

/** Estimated live bytes of the render phase, by owner. */
export interface MemoryEstimate {
  gpuTargets: number
  sourceTiles: number
  tileReadback: number
  band: number
  encoder: number
  total: number
}
