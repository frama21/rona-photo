/**
 * Loads the working bitmap for the Develop view (TDD §5.2 preview rendering).
 *
 * WYSIWYG rule: the preview must come from the SAME pixels the exporter starts
 * from, otherwise edits look different once exported. For RAW that means the
 * LibRaw demosaic — never the camera's embedded JPEG, which carries the
 * camera's own tone curve and would make the preview lie. The first Develop open
 * of a RAW decodes it once (PV2, ADR-0022: to a linear half-float image at the
 * preview resolution) and caches both that linear source and a display JPEG.
 */

import { storage } from "@/core/storage/services/storage.service"
import { DEFAULT_PREVIEW_RESOLUTION } from "@/app/config/app.config"
import type { ImageRecord } from "@/shared/entities/image-record"
import { decodeImageFile } from "@/core/codecs/decode/services/decode-image.service"
import { getOriginalBlob } from "../../catalog/services/project.service"
import { useAppStore } from "@/app/stores"
import { linearPreviewAssetName, previewAssetName } from "./preview-asset.service"
import { loadCachedLinear } from "./linear-cache.service"
import { encodeLinearCache, linearToDisplayRgbaAsync } from "@/core/color/helpers/linear-image.helper"
import type { LinearImage } from "@/core/color/types/raw-color.types"
import { decodePriorityChanged } from "@/core/codecs/decode/services/decode-queue.service"
import type { DecodeOptions, DecodePriority } from "@/core/codecs/decode/types/decode-queue.types"
import { importProfile } from "@/shared/services/catalog/helpers/import-profile.helper"
import type { EditSource, OpenedSource } from "@/shared/services/processing/types/preview-loader.types"
import { MAX_CACHED, MAX_PREFETCHED } from "@/shared/services/processing/constants/preview-loader.constant"

const sourceCache = new Map<string, EditSource>()

/** Loads in progress by photo id: a second caller joins instead of decoding the same file again. */
const inflight = new Map<
  string,
  { promise: Promise<EditSource | null>; users: number; abort: AbortController; priority: DecodePriority }
>()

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
 */
async function cachePreview(projectId: string, image: ImageRecord, source: EditSource): Promise<void> {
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
    }
    await storage.writeAsset(projectId, "previews", previewAssetName(image), blob, "preview")
    // The RAW now has a demosaic to render thumbnails from; let a cold-RAW
    // thumbnail (still on the camera JPEG) heal to match Develop.
    const { invalidateThumbnail } = await import("./thumbnail.service")
    invalidateThumbnail(image)
  } catch {
    // Preview caching is best effort — a failure only costs time next open
  }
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
 * Decodes the original (caching a RAW's preview), or null when it is unsupported, missing or fails to decode.
 * @param projectId - The project id.
 * @param image - The photo.
 * @param opts - Cancellation and priority of the decode.
 * @returns The edit source, or null.
 */
async function decodeAndCache(
  projectId: string,
  image: ImageRecord,
  opts: DecodeOptions = {}
): Promise<EditSource | null> {
  if (image.unsupported) return null
  const original = await getOriginalBlob(image)
  if (!original) return null
  try {
    const source = await decodeOriginal(image, original, opts)
    // Written in the background: the photo is usable now, the cache only saves time on the next open. The bitmap is
    // drawn synchronously at the start of `cachePreview`, before anything can evict it.
    if (image.isRaw) void cachePreview(projectId, image, source)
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
  return join(image, undefined, false, (abort, priority) => resolveSource(image, { signal: abort, priority }))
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
 * with a signal takes part only while it is interested: when every caller has walked away the load is aborted. A
 * background caller (read-ahead) starts a low-priority load; the first foreground caller to join promotes it, so
 * opening a photo never waits behind speculative work.
 * @param image - The photo.
 * @param signal - Aborted when the caller no longer needs the result (omit for a caller that always does).
 * @param background - Whether the caller is speculative.
 * @param start - Starts the load with its abort signal and priority.
 * @returns The load's result.
 */
function join(
  image: ImageRecord,
  signal: AbortSignal | undefined,
  background: boolean,
  start: (abort: AbortSignal, priority: DecodePriority) => Promise<EditSource | null>
): Promise<EditSource | null> {
  let entry = inflight.get(image.id)
  if (!entry) {
    const abort = new AbortController()
    const priority: DecodePriority = { level: background ? 1 : 0 }
    const promise = start(abort.signal, priority).finally(() => inflight.delete(image.id))
    entry = { promise, users: 0, abort, priority }
    inflight.set(image.id, entry)
  } else if (!background && entry.priority.level > 0) {
    entry.priority.level = 0
    decodePriorityChanged()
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
      const complete = join(image, undefined, false, async () => {
        const source = { bitmap: await displayBitmapOf(linear), linear }
        remember(image, source)
        return source
      }).catch(() => null)
      return { linear, bitmap: null, complete }
    }
    checkedLinear = true
  }
  const source = await join(image, signal, false, (abort, priority) =>
    resolveSource(image, { signal: abort, priority }, checkedLinear)
  )
  return source
    ? { linear: source.linear ?? null, bitmap: source.bitmap, complete: Promise.resolve(source) }
    : null
}

/**
 * Gets a photo next to the open one ready so its open is quick: a RAW's cached linear image is read into memory; a
 * RAW without one is decoded (and cached) at low priority when this device can afford it — opening it meanwhile joins
 * that decode and promotes it, and moving away drops it. Bounded to a few photos.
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
  } else if (importProfile().warmUp) {
    await join(image, signal, true, (abort, priority) =>
      resolveSource(image, { signal: abort, priority }, true)
    ).catch(() => null)
  }
}

/**
 * Builds and caches a RAW's PV2 linear source without keeping it in memory, unless it is cached already. Used by
 * the background warm-up; it never touches the in-memory cache Develop reads.
 * @param image - The photo.
 * @param signal - Aborted when the warm-up is superseded.
 * @returns True when the photo's linear source is cached (false when the decode was stopped or failed).
 */
export async function warmEditSource(image: ImageRecord, signal?: AbortSignal): Promise<boolean> {
  const projectId = useAppStore.getState().catalog.projectId
  if (!projectId) return false
  if (await storage.readAsset(projectId, "previews", linearPreviewAssetName(image), "preview")) return true
  // Background priority: a photo somebody opens goes first, and a running warm-up decode is stopped for it.
  const source = await decodeAndCache(projectId, image, { signal, priority: { level: 1 } })
  source?.bitmap.close()
  return source !== null
}

/**
 * The bitmap Develop's 8-bit consumers use (AI masks, Auto, geometry): for a PV2 RAW, its as-shot display rendering.
 * @param image - The photo.
 * @returns The bitmap, or null when the photo can't be loaded.
 */
export async function loadEditBitmap(image: ImageRecord): Promise<ImageBitmap | null> {
  return (await loadEditSource(image))?.bitmap ?? null
}

/**
 * Closes and forgets a photo's cached edit source.
 * @param imageId - The photo id.
 */
export function evictEditBitmap(imageId: string): void {
  sourceCache.get(imageId)?.bitmap.close()
  sourceCache.delete(imageId)
}
