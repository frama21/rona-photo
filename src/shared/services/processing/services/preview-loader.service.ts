/**
 * Loads the working bitmap for the Develop view (TDD §5.2 preview rendering).
 *
 * WYSIWYG rule: the preview must come from the SAME pixels the exporter starts
 * from, otherwise edits look different once exported. For RAW that means the
 * LibRaw demosaic. The first Develop open of a RAW decodes it once (PV2, ADR-0022:
 * to a linear half-float image at the preview resolution) and caches both that
 * linear source and a display JPEG.
 *
 * One deliberate exception (ADR-0031): while that first decode runs, a cold RAW is
 * shown and edited from the preview import stored (the camera's embedded JPEG,
 * with its tone curve), so the photo is not locked for seconds. It is replaced by
 * the real decode as soon as it lands, and the viewer says so meanwhile.
 */

import { storage } from "@/core/storage/services/storage.service"
import { DEFAULT_PREVIEW_RESOLUTION } from "@/app/config/app.config"
import type { ImageRecord } from "@/shared/entities/image-record"
import { decodeImageFile } from "@/core/codecs/decode/services/decode-image.service"
import { getOriginalBlob } from "../../catalog/services/project.service"
import { useAppStore } from "@/app/stores"
import { linearPreviewAssetName, previewAssetName } from "./preview-asset.service"
import { loadCachedLinear, trimLinearCache } from "./linear-cache.service"
import { encodeLinearCache, linearToDisplayRgbaAsync } from "@/core/color/helpers/linear-image.helper"
import { storePhotoLook } from "./photo-match.service"
import type { LinearImage } from "@/core/color/types/raw-color.types"
import { renderDisplayBitmap } from "@/core/render/services/display-render.service"
import type { DecodeOptions, DecodePriority } from "@/core/codecs/decode/types/decode-queue.types"
import type { EditSource, OpenedSource } from "@/shared/services/processing/types/preview-loader.types"
import { MAX_CACHED, MAX_PREFETCHED } from "@/shared/services/processing/constants/preview-loader.constant"

const sourceCache = new Map<string, EditSource>()

/** The 8-bit rendering of a matched PV2 RAW in its camera look, per photo, keyed by its match (`loadEditBitmap`). */
const matchedBitmaps = new Map<string, { key: string; bitmap: Promise<ImageBitmap> }>()

/** Loads in progress by photo id: a second caller joins instead of decoding the same file again. */
const inflight = new Map<string, { promise: Promise<EditSource | null>; users: number; abort: AbortController }>()

/** Linear images read ahead for the photos next to the open one, taken by their open. */
const prefetched = new Map<string, LinearImage>()

/**
 * Whether a photo has a PV2 linear source (a RAW LUMEN decodes itself), which Develop can start from on the GPU.
 * @param image - The photo.
 * @returns True for a decodable, non-enhanced RAW.
 */
function hasLinearSource(image: ImageRecord): boolean {
  return image.isRaw && !image.enhanced && !image.unsupported
}

/**
 * Long edge for generated previews — follows Settings ▸ Preview resolution.
 * @returns The long edge in pixels.
 */
function previewMaxDimension(): number {
  return useAppStore.getState().catalog.projectSettings.previewResolution || DEFAULT_PREVIEW_RESOLUTION
}

/**
 * Scales a bitmap down to the preview resolution (never up).
 * @param bitmap - The decoded image.
 * @returns The scaled bitmap, or the input.
 */
async function downscale(bitmap: ImageBitmap): Promise<ImageBitmap> {
  const scale = Math.min(1, previewMaxDimension() / Math.max(bitmap.width, bitmap.height))
  if (scale >= 1) return bitmap
  const resized = await createImageBitmap(bitmap, {
    resizeWidth: Math.round(bitmap.width * scale),
    resizeHeight: Math.round(bitmap.height * scale),
    resizeQuality: "high"
  })
  bitmap.close()
  return resized
}

/**
 * Caches the demosaiced preview (and, PV2, its linear source) so later opens skip the multi-second decode.
 * @param projectId - The project id.
 * @param image - The photo.
 * @param source - The demosaiced preview.
 * @param invalidate - Whether the thumbnail is re-rendered now (the warm-up does it once its colour match is in).
 */
async function cachePreview(
  projectId: string,
  image: ImageRecord,
  source: EditSource,
  invalidate = true
): Promise<void> {
  try {
    const { bitmap, linear } = source
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    canvas.getContext("2d", { alpha: false })!.drawImage(bitmap, 0, 0)
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.92 })
    if (linear) {
      await storage.writeAsset(
        projectId,
        "previews",
        linearPreviewAssetName(image),
        encodeLinearCache(linear),
        "preview"
      )
      await trimLinearCache(projectId, image.id) // at most LINEAR_CACHE_MAX on disk (ADR-0033)
    }
    await storage.writeAsset(projectId, "previews", previewAssetName(image), blob, "preview")
    // The RAW now has a demosaic to render thumbnails from; let a cold-RAW
    // thumbnail (still on the camera JPEG) heal to match Develop.
    if (invalidate) await refreshThumbnail(image)
  } catch {
    // Preview caching is best effort — a failure only costs time next open
  }
}

/**
 * A photo's record as it is now in the catalog (a match may have landed since it was read).
 * @param image - The photo.
 * @returns The latest record.
 */
function latestRecord(image: ImageRecord): ImageRecord {
  return useAppStore.getState().catalog.images.find(i => i.id === image.id) ?? image
}

/**
 * Re-renders a photo's thumbnail from its current record (a colour match may have landed since it was read).
 * @param image - The photo.
 */
async function refreshThumbnail(image: ImageRecord): Promise<void> {
  const { invalidateThumbnail } = await import("./thumbnail.service")
  invalidateThumbnail(latestRecord(image))
}

/**
 * The as-shot display rendering of a linear image as a bitmap, built in slices so the UI stays responsive.
 * @param linear - The linear image.
 * @returns The bitmap.
 */
async function displayBitmapOf(linear: LinearImage): Promise<ImageBitmap> {
  return createImageBitmap(new ImageData(await linearToDisplayRgbaAsync(linear), linear.width, linear.height))
}

/**
 * A RAW's cached PV2 linear preview with its display rendering, or null when absent or unreadable.
 * @param projectId - The project id.
 * @param image - The photo.
 * @returns The edit source, or null.
 */
async function readCachedLinear(projectId: string, image: ImageRecord): Promise<EditSource | null> {
  const linear = prefetched.get(image.id) ?? (await loadCachedLinear(projectId, image))
  prefetched.delete(image.id)
  if (!linear) return null
  return { bitmap: await displayBitmapOf(linear), linear }
}

/**
 * Decodes the photo's original: a PV2 RAW straight to a preview-sized linear image (area-averaged in linear
 * light), anything else to a downscaled bitmap.
 * @param image - The photo.
 * @param original - The original file's bytes.
 * @param opts - Cancellation and priority of the decode.
 * @returns The edit source.
 */
async function decodeOriginal(image: ImageRecord, original: Blob, opts: DecodeOptions = {}): Promise<EditSource> {
  if (image.enhanced) {
    // The synthetic .DNG is a TIFF, not a real raw — decode via the TIFF
    // path, never libraw (which would reject it).
    const { decodeEnhancedDng } = await import("@/core/codecs/decode/services/decode-image.service")
    return { bitmap: await downscale(await decodeEnhancedDng(original)) }
  }
  // 'full' forces the RAW demosaic path — matching the exporter
  const file = new File([original], image.fileName, { type: image.mimeType })
  const decoded = await decodeImageFile(file, "full", previewMaxDimension(), opts)
  if (decoded.linear) return { bitmap: decoded.bitmap, linear: decoded.linear }
  return { bitmap: await downscale(decoded.bitmap) }
}

/**
 * The edit source from the preview cache: a PV2 RAW's linear preview, else the display preview.
 * @param projectId - The project id.
 * @param image - The photo.
 * @param linearMissing - The caller already found no linear cache: skip looking again.
 * @returns The edit source, or null when nothing usable is cached.
 */
async function readStoredPreview(
  projectId: string,
  image: ImageRecord,
  linearMissing = false
): Promise<EditSource | null> {
  if (image.isRaw && !image.enhanced && !linearMissing) {
    const linear = await readCachedLinear(projectId, image).catch(() => null)
    if (linear) return linear
  }
  const previewBlob = await storage.readAsset(projectId, "previews", previewAssetName(image), "preview")
  if (!previewBlob) return null
  return createImageBitmap(previewBlob).then(
    bitmap => ({ bitmap }),
    () => null
  )
}

/**
 * The preview import stored for a RAW (its embedded JPEG, or a half-size render when it had none), as a bitmap, when
 * it can stand in for the photo while the real decode runs: its shape must match the photo's, else a crop or a
 * retouch spot drawn on it would land somewhere else on the decoded image.
 * @param projectId - The project id.
 * @param image - The photo.
 * @returns The bitmap, or null when there is none or it does not fit the photo.
 */
async function readImportPreview(projectId: string, image: ImageRecord): Promise<ImageBitmap | null> {
  const blob = await storage.readAsset(projectId, "previews", `${image.id}.jpg`, "preview").catch(() => null)
  if (!blob) return null
  const bitmap = await createImageBitmap(blob).catch(() => null)
  if (!bitmap) return null
  const { width, height } = image.dimensions
  const sameShape = width > 0 && height > 0 && Math.abs(bitmap.width / bitmap.height / (width / height) - 1) < 0.01
  if (sameShape) return bitmap
  bitmap.close()
  return null
}

/**
 * Decodes the original (caching a RAW's preview), or null when it is unsupported, missing or fails to decode.
 * @param projectId - The project id.
 * @param image - The photo.
 * @param opts - Cancellation and priority of the decode.
 * @param cacheInBackground - False when the caller writes the cache itself (`cachePreview`).
 * @returns The edit source, or null.
 */
async function decodeAndCache(
  projectId: string,
  image: ImageRecord,
  opts: DecodeOptions = {},
  cacheInBackground = true
): Promise<EditSource | null> {
  if (image.unsupported) return null
  const original = await getOriginalBlob(image)
  if (!original) return null
  try {
    const source = await decodeOriginal(image, original, opts)
    // Written in the background: the photo is usable now, the cache only saves time on the next open. The bitmap is
    // drawn synchronously at the start of `cachePreview`, before anything can evict it.
    if (image.isRaw && cacheInBackground) void cachePreview(projectId, image, source)
    return source
  } catch {
    return null
  }
}

/**
 * Keeps a loaded source in the LRU cache, and records a pre-PV2 RAW's as-shot white on its first PV2 decode.
 * @param image - The photo.
 * @param source - The loaded edit source.
 */
function remember(image: ImageRecord, source: EditSource): void {
  // A RAW imported before PV2 learns its as-shot white on its first PV2 decode (Temp/Tint display, XMP).
  const color = source.linear?.color
  if (color && !image.asShot)
    useAppStore.getState().catalog.updateImage(image.id, {
      asShot: { kelvin: color.asShotKelvin, tint: color.asShotTint }
    })
  sourceCache.set(image.id, source)
  // LRU eviction (TDD §9.2 memory management)
  if (sourceCache.size > MAX_CACHED) {
    const oldest = sourceCache.keys().next().value as string
    sourceCache.get(oldest)?.bitmap.close()
    sourceCache.delete(oldest)
    dropMatchedBitmap(oldest)
  }
}

/**
 * What Develop edits: for a PV2 RAW the linear image plus its as-shot display bitmap, otherwise the bitmap. Read
 * from the preview cache, or decoded from the original (then cached).
 * @param image - The photo.
 * @returns The edit source, or null when the photo can't be loaded.
 */
export async function loadEditSource(image: ImageRecord): Promise<EditSource | null> {
  const cached = sourceCache.get(image.id)
  if (cached) return cached
  return join(image, undefined, (abort, priority) => resolveSource(image, { signal: abort, priority }))
}

/**
 * Reads or decodes the photo's source and keeps it in the LRU cache.
 * @param image - The photo.
 * @param opts - Cancellation and priority of the decode.
 * @param linearMissing - The caller already found no linear cache.
 * @returns The edit source, or null.
 */
async function resolveSource(
  image: ImageRecord,
  opts: DecodeOptions = {},
  linearMissing = false
): Promise<EditSource | null> {
  const projectId = useAppStore.getState().catalog.projectId
  if (!projectId) return null
  const source =
    (await readStoredPreview(projectId, image, linearMissing)) ?? (await decodeAndCache(projectId, image, opts))
  if (source) remember(image, source)
  return source
}

/**
 * Runs `start` for a photo unless a load of it is already in progress, in which case it joins that one. A caller
 * with a signal takes part only while it is interested: when every caller has walked away the load is aborted.
 * Every caller is in the foreground (nothing is read ahead by decoding any more, ADR-0033), so loads run at priority 0.
 * @param image - The photo.
 * @param signal - Aborted when the caller no longer needs the result (omit for a caller that always does).
 * @param start - Starts the load with its abort signal and priority.
 * @returns The load's result.
 */
function join(
  image: ImageRecord,
  signal: AbortSignal | undefined,
  start: (abort: AbortSignal, priority: DecodePriority) => Promise<EditSource | null>
): Promise<EditSource | null> {
  let entry = inflight.get(image.id)
  if (!entry) {
    const abort = new AbortController()
    const promise = start(abort.signal, { level: 0 }).finally(() => inflight.delete(image.id))
    entry = { promise, users: 0, abort }
    inflight.set(image.id, entry)
  }
  const joined = entry
  if (signal) {
    joined.users++
    signal.addEventListener(
      "abort",
      () => {
        if (--joined.users <= 0) joined.abort.abort()
      },
      { once: true }
    )
  } else {
    joined.users = Number.POSITIVE_INFINITY // someone always needs it: never abort
  }
  return joined.promise
}

/**
 * What Develop needs to start editing a photo. A RAW whose linear source is cached (or read ahead) opens from that
 * alone — the GPU renders from it — and its 8-bit rendering, only needed by the CPU fallback and 8-bit tools, follows
 * in `complete`. Anything else resolves once decoded, with the bitmap already in hand. Abort the signal when the
 * photo is no longer wanted (the user moved on): a decode still waiting its turn is dropped.
 * @param image - The photo.
 * @param signal - Aborted when the open is superseded.
 * @returns The opened source, or null when the photo can't be loaded.
 */
export async function openEditSource(image: ImageRecord, signal?: AbortSignal): Promise<OpenedSource | null> {
  const cached = sourceCache.get(image.id)
  if (cached) return { linear: cached.linear ?? null, bitmap: cached.bitmap, complete: Promise.resolve(cached) }

  const projectId = useAppStore.getState().catalog.projectId
  if (!projectId) return null

  let checkedLinear = false
  if (hasLinearSource(image) && !inflight.has(image.id)) {
    const linear = prefetched.get(image.id) ?? (await loadCachedLinear(projectId, image).catch(() => null))
    if (signal?.aborted) return null
    if (linear) {
      prefetched.delete(image.id)
      const complete = join(image, undefined, async () => {
        const source = { bitmap: await displayBitmapOf(linear), linear }
        remember(image, source)
        return source
      }).catch(() => null)
      return { linear, bitmap: null, complete }
    }
    checkedLinear = true
  }
  // A cold RAW: edit from the import-time preview at once while the real decode runs (ADR-0030). Same load as below,
  // so it is joined, aborted and prioritised like any other.
  if (hasLinearSource(image)) {
    const preview = await readImportPreview(projectId, image)
    if (signal?.aborted) {
      preview?.close()
      return null
    }
    if (preview) {
      const complete = join(image, signal, (abort, priority) =>
        resolveSource(image, { signal: abort, priority }, checkedLinear)
      ).catch(() => null)
      return { linear: null, bitmap: preview, preview: true, complete }
    }
  }
  const source = await join(image, signal, (abort, priority) =>
    resolveSource(image, { signal: abort, priority }, checkedLinear)
  )
  return source
    ? { linear: source.linear ?? null, bitmap: source.bitmap, complete: Promise.resolve(source) }
    : null
}

/**
 * Gets a photo next to the open one ready so its open is quick: a RAW's cached linear image is read into memory. A RAW
 * without one is not decoded ahead (ADR-0033): it opens on its camera JPEG and decodes then. Bounded to a few photos.
 * @param image - The neighbouring photo.
 * @param signal - Aborted when the user has moved on and the photo is no longer a neighbour.
 * @returns When done.
 */
export async function prefetchEditSource(image: ImageRecord, signal?: AbortSignal): Promise<void> {
  const projectId = useAppStore.getState().catalog.projectId
  if (!projectId || !hasLinearSource(image) || sourceCache.has(image.id) || prefetched.has(image.id)) return
  if (inflight.has(image.id) || signal?.aborted) return
  const linear = await loadCachedLinear(projectId, image).catch(() => null)
  if (signal?.aborted) return
  if (linear) {
    prefetched.set(image.id, linear)
    while (prefetched.size > MAX_PREFETCHED) prefetched.delete(prefetched.keys().next().value as string)
  }
}

/**
 * Brings an edited RAW's Library thumbnail up to date in the background: builds (or reads) its PV2 linear source, fits
 * its colour match to the camera preview (ADR-0032) and renders the thumbnail at once, before the linear cache limit
 * may drop the source again (ADR-0033). Used by the background warm-up; it never touches the in-memory cache Develop
 * reads.
 * @param image - The photo.
 * @param signal - Aborted when the warm-up is superseded.
 * @returns True when the photo was handled (false when the decode was stopped or failed).
 */
export async function warmEditSource(image: ImageRecord, signal?: AbortSignal): Promise<boolean> {
  const projectId = useAppStore.getState().catalog.projectId
  if (!projectId) return false
  const { isThumbnailCurrent, renderThumbnailNow } = await import("./thumbnail.service")
  if (isThumbnailCurrent(image)) return true
  const linear = await loadCachedLinear(projectId, image).catch(() => null)
  if (linear) {
    await storePhotoLook(image, linear)
    await renderThumbnailNow(latestRecord(image)).catch(() => false)
    return true
  }
  // Background priority: a photo somebody opens goes first, and a running warm-up decode is stopped for it.
  const source = await decodeAndCache(projectId, image, { signal, priority: { level: 1 } }, false)
  if (!source) return false
  try {
    // The cache first (the thumbnail renders from it), then the match, then one render in the camera's look.
    await cachePreview(projectId, image, source, false)
    if (source.linear) await storePhotoLook(image, source.linear)
    await renderThumbnailNow(latestRecord(image)).catch(() => false)
  } finally {
    source.bitmap.close()
  }
  return true
}

/**
 * The bitmap Develop's 8-bit consumers use (Auto, Auto WB, AI masks, Upright, AI Enhance): for a PV2 RAW, its as-shot
 * display rendering in the photo's own camera look (ADR-0032) — the open source's bitmap is rendered before the match
 * is known, so a matched photo gets its own rendering (cached per photo and match).
 * @param image - The photo.
 * @returns The bitmap, or null when the photo can't be loaded.
 */
export async function loadEditBitmap(image: ImageRecord): Promise<ImageBitmap | null> {
  const source = await loadEditSource(image)
  if (!source) return null
  const match = latestRecord(image).editSettings.cameraProfile.match
  if (!source.linear || !match) return source.bitmap
  const key = JSON.stringify(match)
  let entry = matchedBitmaps.get(image.id)
  if (entry?.key !== key) {
    dropMatchedBitmap(image.id)
    entry = { key, bitmap: renderDisplayBitmap(source.linear, match) }
    matchedBitmaps.set(image.id, entry)
  }
  return entry.bitmap.catch(() => source.bitmap)
}

/**
 * Closes and forgets a photo's matched 8-bit rendering.
 * @param imageId - The photo id.
 */
function dropMatchedBitmap(imageId: string): void {
  void matchedBitmaps
    .get(imageId)
    ?.bitmap.then(b => b.close())
    .catch(() => undefined)
  matchedBitmaps.delete(imageId)
}

/**
 * Closes and forgets a photo's cached edit source.
 * @param imageId - The photo id.
 */
export function evictEditBitmap(imageId: string): void {
  sourceCache.get(imageId)?.bitmap.close()
  sourceCache.delete(imageId)
  dropMatchedBitmap(imageId)
}

/**
 * The preview import stored for a RAW (its camera preview), for the colour match of a photo that opens from a cached
 * linear source. The caller closes the bitmap.
 * @param image - The photo.
 * @returns The bitmap, or null when there is none or it does not fit the photo.
 */
export async function loadImportPreview(image: ImageRecord): Promise<ImageBitmap | null> {
  const projectId = useAppStore.getState().catalog.projectId
  return projectId && hasLinearSource(image) ? readImportPreview(projectId, image) : null
}
