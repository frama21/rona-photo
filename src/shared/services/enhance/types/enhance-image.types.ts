import type { EnhancementType } from "@/shared/entities/image-record/index"

export type EnhanceMode = "duplicate" | "replace"

/** Per-image run controls: cancel + 0..1 tile progress for this photo. */
export interface ImageRunOptions {
  signal?: AbortSignal
  onProgress?: (fraction: number) => void
}

export interface EnhanceOption {
  type: EnhancementType
  /** Denoise strength 0–100 (type === "denoise"). */
  strength?: number
  /** Super-resolution factor (type === "superres"). */
  scale?: 2 | 4
}

export interface EnhanceResult {
  ok: boolean
  imageId?: string
  error?: "not-raw" | "no-source" | "model-missing" | "failed" | "cancelled"
  /** Missing model's name when error === "model-missing". */
  modelName?: string
  /** Failure detail when error === "failed". */
  message?: string
}

export interface BatchEnhanceResult {
  /** Ids of the images produced/updated (new ids for duplicate, same for replace). */
  succeeded: string[]
  failed: number
  /** True when a model was missing — the run aborts early (all photos would fail). */
  modelMissing: boolean
  modelName?: string
  /** True when the run was cancelled (partial results are still returned). */
  cancelled: boolean
}

/** Batch run controls: cancel + overall 0..1 progress with the current photo name. */
export interface BatchRunOptions {
  signal?: AbortSignal
  onProgress?: (fraction: number, currentName: string) => void
}
