import type { ThumbnailResult } from "@/core/codecs/decode/types"
import type { EnhancementType, ImageRecord } from "@/core/entities/image-record"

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

/** What the engine reports for one photo: `gone` means its owner no longer has it. */
export type EnhanceOutcome = Omit<EnhanceResult, "error"> & {
  error?: NonNullable<EnhanceResult["error"]> | "gone"
}

/** An enhanced result, ready to be stored. */
export interface BakedOutput {
  /** The best-effort DNG. */
  dng: Blob
  /** The encoded thumbnails and editor preview. */
  thumbs: ThumbnailResult[]
  /** Perceptual hash of the enhanced pixels. */
  phash: string
  width: number
  height: number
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

/** One photo to enhance. */
export interface EnhanceJob {
  projectId: string
  /** The photo as it was when the run started. */
  image: ImageRecord
  /** Its pixels; the caller keeps them open until the run ends. */
  source: ImageBitmap
  option: EnhanceOption
  mode: EnhanceMode
  /** The thumbnail and preview sizes to rebuild. */
  sizes: ReadonlyArray<{ name: string; maxDimension: number }>
  /** The identity of the result: the new photo's id, and when it was made. */
  stamp: { id: string; at: string }
}

/** The photo's owner: the result is applied through it, and only while it still has the photo. */
export interface EnhanceOwner {
  /** The record as it is now, or undefined when it was removed or its project was left. */
  current: () => ImageRecord | undefined
  add: (record: ImageRecord) => void
  /**
   * Applies the patch to the photo.
   * @returns The thumbnail signature it retires, if any.
   */
  replace: (patch: Partial<ImageRecord>) => string | undefined
}
