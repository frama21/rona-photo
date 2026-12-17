import type { EditSettings } from "@/core/entities/edit-settings"
import type { ImageRecord } from "@/core/entities/image-record"
import type { ExportSettings } from "@/core/entities/preset"
import type { GpuPreference, ParsedLUT } from "@/core/render/types"
import type { PhotoExportJob, PhotoExportResult } from "./export-job.types"
import type { ExportCapabilities } from "./export-profile.types"
import type { ExportSite } from "./export-target.types"
import type { ExportPhaseEvent, ExportTrace } from "./export-trace.types"
import type { PhotoCallbacks } from "./export-worker-client.types"

/** Where the engine gets what one photo's job needs: the caller knows where the project keeps it. */
export interface PhotoSources {
  /** The original file, or null when it is out of reach (the stored preview is used then). */
  original: (image: ImageRecord) => Promise<Blob | null>
  maskBitmap: (bitmapRef: string) => Promise<ImageBitmap | null>
  lut: (settings: EditSettings) => Promise<ParsedLUT | null>
  watermark: () => Promise<Blob | null>
  grainSeed: (image: ImageRecord) => number
}

/** What the jobs of one batch share. */
export interface ExportJobContext {
  jobId: string
  /** The project the photos belong to, whichever is open by now. */
  projectId: string
  settings: ExportSettings
  gpuBackend: GpuPreference
  hints: Pick<ExportCapabilities, "coarsePointer" | "isIOS">
  sources: PhotoSources
}

/** What a batch did so far. */
export interface ExportRunResult {
  exported: number
  cancelled: boolean
  /** The files written, as paths below the folder they went to, and inside the project folder when they are in it. */
  written: Array<{ imageId: string; path: string; inProject: string | null }>
  /** RAW photos exported at their embedded preview's resolution (LibRaw could not run). */
  embeddedPreview?: number
  /** Photos exported by the CPU fallback (no GPU backend worked in the worker): crop and core adjustments only. */
  cpuFallback?: number
  /** RAW photos whose camera-look match (ADR-0032) could not be fitted before export, so they lack it. */
  matchMissing?: number
  /** Stopped because a photo's failure asked for it (the folder's write permission lapsed). */
  paused?: boolean
}

/** One batch to run; `result` is filled in as it goes. */
export interface ExportRun extends ExportJobContext {
  images: ImageRecord[]
  site: ExportSite
  /** Aborted by this batch's own cancel. */
  signal: AbortSignal
  result: ExportRunResult
  /** `{Sequence}` numbers fixed by an earlier run (a retry of the failed photos); default is the batch position. */
  sequenceOf?: ReadonlyMap<string, number>
}

/** Where one photo's phases are recorded. */
export interface ExportTraceSink {
  record: (event: ExportPhaseEvent) => void
  finish: (outcome: ExportTrace["outcome"]) => void
}

/** What a batch asks of its caller. */
export interface ExportRunHooks {
  /** The worker that renders one photo, and its release after the batch. */
  exportPhoto: (
    job: PhotoExportJob,
    transfer: Transferable[],
    callbacks: PhotoCallbacks
  ) => { done: Promise<PhotoExportResult>; cancel: () => void }
  dispose: () => void
  /** The photo's latest record before its job is built, with the camera-look match fitted. */
  prepare: (image: ImageRecord) => Promise<{ image: ImageRecord; missing: boolean }>
  trace: (image: ImageRecord, index: number) => ExportTraceSink
  /** How much of the photo at `index` is done (0–1). */
  progress: (index: number, fraction: number) => void
  /** Hands a finished file on. */
  deliver: (
    file: Blob,
    path: string,
    target: PhotoExportJob["target"],
    image: ImageRecord,
    inProject: string | null
  ) => Promise<void>
  /** The photo at `index` was exported. */
  done: (index: number) => void
  /** Records a failed photo; true pauses the batch. */
  failed: (image: ImageRecord, err: unknown, sequence: number) => Promise<boolean>
  /** The photo left the batch, exported or not (the resume checkpoint). */
  advance: (imageId: string) => void
}
