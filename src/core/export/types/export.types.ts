import type { EditSettings } from "@/shared/entities/edit-settings"
import type { Mask } from "@/shared/entities/masks"
import type { ExportSettings } from "@/shared/entities/preset"
import type { ExifWriteSource } from "@/core/codecs/exif/helpers/exif-writer.helper"
import type { GpuPreference } from "@/core/render/services/renderer.service"
import type { ParsedLUT } from "@/core/render/helpers/lut.helper"

/**
 * Everything `composeExport` needs, all structured-cloneable or transferable.
 * The orchestrator transfers `source` and the `aiMaskBitmaps` (they are freshly
 * decoded per photo); `lut`, `watermarkBlob` and `originalForExif` are cloned,
 * NOT transferred — the LUT in particular is a shared cached object and
 * detaching it would corrupt every later photo in the batch.
 */
export interface ComposeExportInput {
  source: ImageBitmap
  editSettings: EditSettings
  masks: Mask[]
  aiMaskBitmaps: Array<{ id: string; bitmap: ImageBitmap }>
  lut: ParsedLUT | null
  watermarkBlob: Blob | null
  settings: ExportSettings
  grainSeed: number
  /** The JPEG original whose EXIF to splice back in — set only when applicable. */
  originalForExif: Blob | null
  /**
   * Parsed metadata to SYNTHESISE an Exif block from, when there is no original
   * JPEG to copy (RAW/PNG/TIFF sources, or PNG/TIFF outputs). Null in "none"
   * mode. `width`/`height` are filled in at compose time with the output size.
   */
  exifSource: ExifWriteSource | null
  /** GPU backend preference (resolved on the main thread; the worker has no store). */
  gpuBackend: GpuPreference
}
