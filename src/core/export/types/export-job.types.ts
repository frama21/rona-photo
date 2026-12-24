import type { EditSettings } from "@/core/entities/edit-settings"
import type { Mask } from "@/core/entities/masks"
import type { ExportSettings } from "@/core/entities/preset"
import type { ExifWriteSource } from "@/core/codecs/exif/types"
import type { GpuPreference, ParsedLUT } from "@/core/render/types"
import type { ExportPhaseEvent } from "@/core/export/types/export-trace.types"
import type { ExportCapabilities } from "./export-profile.types"
import type { RawColor } from "@/core/color/types"
import type { SourceKind } from "./tiled-render.types"
import type { SourceTileCache } from "@/core/export/services"

/** How the worker decodes a photo's source file. */
export type SourceFormat = "raw" | "enhanced-dng" | "image"

/** One photo of an export batch, everything the worker needs (no store, no storage access). */
export interface PhotoExportJob {
  jobId: string
  imageId: string
  /** The original file, or the cached preview when the original is unreachable. */
  source: Blob
  sourceName: string
  sourceFormat: SourceFormat
  /** The RAW already failed to decode this session: go straight to its embedded preview. */
  skipRawDecode?: boolean
  /** A TIFF imported before its orientation and profile were applied keeps that look. */
  asStored?: boolean
  /** Source size as catalogued (used for the preflight estimate before decoding). */
  sourceWidth: number
  sourceHeight: number
  editSettings: EditSettings
  masks: Mask[]
  aiMaskBitmaps: Array<{ id: string; bitmap: ImageBitmap }>
  lut: ParsedLUT | null
  watermarkBlob: Blob | null
  settings: ExportSettings
  grainSeed: number
  /** Original JPEG for copying its Exif segment verbatim (JPEG → JPEG, "All", with location). */
  originalForExif: Blob | null
  exifSource: ExifWriteSource | null
  gpuBackend: GpuPreference
  /** The source file's PPI when the catalog knows it; otherwise the worker reads it from the file (else FALLBACK_PPI). */
  sourcePpi?: number
  /** Main-thread hints (pointer, iOS) for the device profile. */
  hints: Pick<ExportCapabilities, "coarsePointer" | "isIOS">
  /** Where the file goes: a file handle in a picked folder, or OPFS (`/.export-out/<jobId>/<fileName>`). */
  target: { kind: "handle"; handle: FileSystemFileHandle } | { kind: "opfs"; fileName: string }
}

/** Why a photo failed, as a stable code the UI translates. */
export type ExportFailureCode =
  | "memory"
  | "storage"
  | "texture"
  | "decode"
  | "render"
  | "encode"
  | "write"
  | "cancelled"
  | "crashed"
  | "unavailable"

/** Progress of the current photo. */
export interface PhotoProgress {
  band: number
  bands: number
}

/** A finished photo. */
export interface PhotoExportResult {
  file: Blob
  width: number
  height: number
  backend: string
  /** True when a RAW could only be exported at its embedded preview's resolution. */
  fromEmbeddedPreview: boolean
}

/** Callbacks from the per-photo pipeline. */
export interface PhotoExportHooks {
  onProgress: (p: PhotoProgress) => void
  onPhase: (e: ExportPhaseEvent) => void
  signal: AbortSignal
}

/** A photo's decoded source, stored as tiles. */
export interface DecodedSource {
  cache: SourceTileCache
  kind: SourceKind
  color?: RawColor
  fromEmbeddedPreview: boolean
}
