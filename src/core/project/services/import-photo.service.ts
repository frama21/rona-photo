/** One file becomes one photo of a project: decode, EXIF, thumbnails and preview, hash, sidecar, original. */
import { generateThumbnails, computePHash } from "@/core/codecs/decode/helpers"
import {
  decodeHeadPreview,
  decodeImageFile,
  isRawFile,
  UnsupportedFormatError
} from "@/core/codecs/decode/services"
import { rasterFormat } from "@/core/codecs/decode/helpers"
import { extractExif } from "@/core/codecs/exif/helpers"
import { createDefaultEditSettings } from "@/core/entities/edit-settings"
import { RAW_PROCESS_VERSION, type ImageRecord } from "@/core/entities/image-record"
import { timedStage } from "@/core/helpers"
import { storage } from "@/core/storage/services"
import type { ScannedFile } from "@/core/storage/types"
import type { PhotoImport } from "../types"
import { applySidecarFiles } from "./sidecar-read.service"

/**
 * Writes a photo's thumbnails and preview.
 * @param projectId - The project.
 * @param id - The photo.
 * @param thumbs - The encoded sizes.
 */
async function writeThumbnails(
  projectId: string,
  id: string,
  thumbs: Awaited<ReturnType<typeof generateThumbnails>>
): Promise<void> {
  await Promise.all(
    thumbs.map(thumb =>
      storage.writeAsset(
        projectId,
        thumb.name === "preview" ? "previews" : "thumbnails",
        `${id}.jpg`,
        thumb.blob,
        thumb.name as "sm" | "md" | "lg" | "preview"
      )
    )
  )
}

/**
 * Makes a photo's thumbnails and preview again from its original (a project opened on a device without them). A RAW's
 * come from the camera's JPEG at the start of the file when it can be used, without starting LibRaw.
 * @param projectId - The project.
 * @param image - The photo.
 * @param original - Its original file.
 * @param previewResolution - Long edge of the preview.
 * @param sizes - The thumbnails and preview to write.
 */
export async function rebuildThumbnails(
  projectId: string,
  image: ImageRecord,
  original: Blob,
  previewResolution: number,
  sizes: PhotoImport["sizes"]
): Promise<void> {
  const file = new File([original], image.fileName, { type: image.mimeType })
  const bitmap =
    (isRawFile(file.name) && (await decodeHeadPreview(file, image.dimensions, previewResolution))) ||
    (await decodeImageFile(file, "import", previewResolution, { asStored: !image.tiffManaged })).bitmap
  const thumbs = await generateThumbnails(bitmap, sizes)
  bitmap.close()
  await writeThumbnails(projectId, image.id, thumbs)
}

/**
 * Imports one file: decodes it, extracts EXIF, writes thumbnails and the preview (and the original when copying), and
 * builds its record.
 * @param scanned - The file and its relative path and sidecars.
 * @param opts - The project, what to write and the sidecar limits.
 * @returns The new record (throws for a file that cannot be decoded).
 */
export async function importPhoto(scanned: ScannedFile, opts: PhotoImport): Promise<ImageRecord> {
  const { projectId, copyOriginal, previewResolution, sizes, rules } = opts
  const { file, relativePath } = scanned
  const id = rules.newId()
  const exif = await timedStage(file.name, "exif", () => extractExif(file))
  const raw = isRawFile(file.name)

  const record: ImageRecord = {
    id,
    fileName: file.name,
    relativePath,
    fileSize: file.size,
    mimeType: file.type || "application/octet-stream",
    dimensions: { width: 0, height: 0 },
    captureDate: exif.dateTime ?? new Date(file.lastModified).toISOString(),
    importDate: new Date().toISOString(),
    exif,
    rating: 0,
    colorLabel: "none",
    flag: "none",
    keywords: [],
    metadata: {},
    editSettings: createDefaultEditSettings(),
    masks: [],
    snapshots: [],
    history: [],
    historyIndex: -1,
    phash: "",
    isRaw: raw,
    ...(raw ? { processVersion: RAW_PROCESS_VERSION } : {}),
    unsupported: false,
    missing: false,
    processed: false
  }

  try {
    const decoded = await timedStage(file.name, "decode", () =>
      decodeImageFile(file, "import", previewResolution, { photoId: id })
    )
    const { bitmap } = decoded
    void timedStage(file.name, `bitmap:${decoded.width}x${decoded.height}`, () => 0)
    // RAW previews may be smaller than the sensor output — record full dims
    record.dimensions = {
      width: decoded.fullWidth ?? decoded.width,
      height: decoded.fullHeight ?? decoded.height
    }
    if (decoded.fromEmbeddedPreview) record.fromEmbeddedPreview = true
    if (rasterFormat(file.name) === "tiff") record.tiffManaged = true
    // LibRaw metadata is more reliable than exifreader for RAW files
    if (decoded.exif) {
      record.exif = { ...record.exif, ...decoded.exif }
      if (decoded.exif.dateTime) record.captureDate = decoded.exif.dateTime
    }
    if (decoded.rawColor)
      record.asShot = { kelvin: decoded.rawColor.asShotKelvin, tint: decoded.rawColor.asShotTint }
    record.phash = await timedStage(file.name, "phash", () => computePHash(bitmap))

    const thumbs = await timedStage(file.name, "thumbs-encode", () => generateThumbnails(bitmap, sizes))
    await timedStage(file.name, "thumbs-write", () => writeThumbnails(projectId, id, thumbs))
    bitmap.close()
  } catch (err) {
    if (err instanceof UnsupportedFormatError) {
      record.unsupported = true
      record.decodeError = err.message
      record.decodeErrorKind = err.reason
    } else {
      throw err
    }
  }

  // Hydrate develop state from a sibling sidecar (edits/rating/label survive a
  // another editor or a prior RONA session). Applied after decode so it wins over
  // defaults but does not disturb dimensions/exif/phash.
  if (scanned.sidecar)
    await timedStage(file.name, "sidecar", () => applySidecarFiles(record, scanned.sidecar!, rules))

  // OPFS-mode projects keep a copy of the original so editing survives reloads
  if (copyOriginal && !record.unsupported) {
    await timedStage(file.name, "original-copy", () =>
      storage.writeAsset(projectId, "originals", relativePath, file)
    )
  }

  return record
}
