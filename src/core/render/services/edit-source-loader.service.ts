/**
 * Loads the working bitmap for the Develop view (TDD §5.2 preview rendering).
 *
 * WYSIWYG rule: the preview must come from the SAME pixels the exporter starts
 * from, otherwise edits look different once exported. For RAW that means the
 * LibRaw demosaic. The first Develop open of a RAW decodes it once (PV2, ADR-0022:
 * to a linear half-float image at the preview resolution) and caches both that
 * linear source and a display JPEG.
 *
 * A cold RAW (ADR-0050, which supersedes ADR-0031's stage-1 editing) opens in three steps: the preview import
 * stored (the camera's embedded JPEG) shows at once, view-only; the half-size linear decode makes it editable
 * (about 0.8-0.9 s for 24 MP, the same PV2 maths as the final source); the full AHD decode then swaps in and is
 * the only thing ever cached. Thumbnails, the Smart Preview cache and export always come from AHD.
 */

import { storage } from "@/core/storage/services"
import type { ImageRecord } from "@/core/entities/image-record"
import {
  decodeEnhancedDng,
  decodeImageFile,
  decodeRawInterim,
  encodeLinearCacheOffThread
} from "@/core/codecs/decode/services"
import { linearToDisplayRgbaAsync } from "@/core/color/helpers"
import type { LinearImage } from "@/core/color/types"
import type { DecodeOptions } from "@/core/codecs/decode/types"
import { hasLinearSource, linearPreviewAssetName, previewAssetName } from "../helpers"
import { closeBitmap } from "./bitmap-hold.service"
import { renderDisplayBitmap } from "./display-render.service"
import { readImportPreview } from "./import-preview.service"
import { join } from "./joined-load.service"
import type { EditSource, EditSourceDeps, Inflight, OpenedSource } from "@/core/render/types"
import { MAX_CACHED, MAX_PREFETCHED } from "@/core/render/constants"

/**
 * The as-shot display rendering of a linear image as a bitmap, built in slices so the UI stays responsive.
 * @param linear - The linear image.
 * @returns The bitmap.
 */
async function displayBitmapOf(linear: LinearImage): Promise<ImageBitmap> {
  return createImageBitmap(new ImageData(await linearToDisplayRgbaAsync(linear), linear.width, linear.height))
}

/** The photos' edit sources: one decode per photo, the recent ones kept in memory. */
export class EditSourceLoader {
  private readonly sourceCache = new Map<string, EditSource>()
  /** The 8-bit rendering of a matched PV2 RAW in its camera look, per photo, keyed by its match (`bitmapFor`). */
  private readonly matchedBitmaps = new Map<string, { key: string; bitmap: Promise<ImageBitmap> }>()
  /** Loads in progress by photo id: a second caller joins instead of decoding the same file again. */
  private readonly inflight = new Map<string, Inflight<EditSource | null>>()
  /** Half-size (interim) decodes in progress by photo id, joined the same way. */
  private readonly interimInflight = new Map<string, Inflight<LinearImage | null>>()
  /** Linear images read ahead for the photos next to the open one, taken by their open. */
  private readonly prefetched = new Map<string, LinearImage>()

  constructor(private readonly deps: EditSourceDeps) {}

  /**
   * Scales a bitmap down to the preview resolution (never up).
   * @param bitmap - The decoded image.
   * @returns The scaled bitmap, or the input.
   */
  private async downscale(bitmap: ImageBitmap): Promise<ImageBitmap> {
    const scale = Math.min(1, this.deps.previewSize() / Math.max(bitmap.width, bitmap.height))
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
  private async cachePreview(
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
          await encodeLinearCacheOffThread(linear, { source: "ahd" }),
          "preview"
        )
        await this.deps.trimLinear(projectId, image.id) // within the byte budget on disk (ADR-0050)
      }
      await storage.writeAsset(projectId, "previews", previewAssetName(image), blob, "preview")
      // The RAW now has a demosaic to render thumbnails from; let a cold-RAW
      // thumbnail (still on the camera JPEG) heal to match Develop.
      if (invalidate) this.deps.thumbnails()?.invalidate(this.latestRecord(image))
    } catch {
      // Preview caching is best effort — a failure only costs time next open
    }
  }

  /**
   * A photo's record as it is now in the catalog (a match may have landed since it was read).
   * @param image - The photo.
   * @returns The latest record.
   */
  private latestRecord(image: ImageRecord): ImageRecord {
    return this.deps.record(image.id) ?? image
  }

  /**
   * A RAW's cached PV2 linear preview with its display rendering, or null when absent or unreadable.
   * @param projectId - The project id.
   * @param image - The photo.
   * @returns The edit source, or null.
   */
  private async readCachedLinear(projectId: string, image: ImageRecord): Promise<EditSource | null> {
    const linear = this.prefetched.get(image.id) ?? (await this.deps.loadLinear(projectId, image))
    this.prefetched.delete(image.id)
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
  private async decodeOriginal(image: ImageRecord, original: Blob, opts: DecodeOptions = {}): Promise<EditSource> {
    if (image.enhanced) {
      // The synthetic .DNG is a TIFF, not a real raw — decode via the TIFF
      // path, never libraw (which would reject it).
      return { bitmap: await this.downscale(await decodeEnhancedDng(original)) }
    }
    // 'full' forces the RAW demosaic path — matching the exporter
    const file = new File([original], image.fileName, { type: image.mimeType })
    const decoded = await decodeImageFile(file, "full", this.deps.previewSize(), opts)
    if (decoded.linear) return { bitmap: decoded.bitmap, linear: decoded.linear }
    return { bitmap: await this.downscale(decoded.bitmap) }
  }

  /**
   * The edit source from the preview cache: a PV2 RAW's linear preview, else the display preview.
   * @param projectId - The project id.
   * @param image - The photo.
   * @param linearMissing - The caller already found no linear cache: skip looking again.
   * @returns The edit source, or null when nothing usable is cached.
   */
  private async readStoredPreview(
    projectId: string,
    image: ImageRecord,
    linearMissing = false
  ): Promise<EditSource | null> {
    if (image.isRaw && !image.enhanced && !linearMissing) {
      const linear = await this.readCachedLinear(projectId, image).catch(() => null)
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
   * @param cacheInBackground - False when the caller writes the cache itself (`cachePreview`).
   * @returns The edit source, or null.
   */
  private async decodeAndCache(
    projectId: string,
    image: ImageRecord,
    opts: DecodeOptions = {},
    cacheInBackground = true
  ): Promise<EditSource | null> {
    if (image.unsupported) return null
    const original = await this.deps.originalBlob(image)
    if (!original) return null
    try {
      const source = await this.decodeOriginal(image, original, opts)
      // Written in the background: the photo is usable now, the cache only saves time on the next open. The bitmap is
      // drawn synchronously at the start of `cachePreview`, before anything can evict it.
      if (image.isRaw && cacheInBackground) void this.cachePreview(projectId, image, source)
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
  private remember(image: ImageRecord, source: EditSource): void {
    // A RAW imported before PV2 learns its as-shot white on its first PV2 decode (Temp/Tint display, XMP).
    const color = source.linear?.color
    if (color && !image.asShot)
      this.deps.setAsShot(image.id, { kelvin: color.asShotKelvin, tint: color.asShotTint })
    this.sourceCache.set(image.id, source)
    // LRU eviction (TDD §9.2 memory management)
    if (this.sourceCache.size > MAX_CACHED) this.evict(this.sourceCache.keys().next().value as string)
  }

  /**
   * What Develop edits: for a PV2 RAW the linear image plus its as-shot display bitmap, otherwise the bitmap. Read
   * from the preview cache, or decoded from the original (then cached).
   * @param image - The photo.
   * @returns The edit source, or null when the photo can't be loaded.
   */
  async load(image: ImageRecord): Promise<EditSource | null> {
    const cached = this.sourceCache.get(image.id)
    if (cached) return cached
    return join(this.inflight, image, undefined, (abort, priority) =>
      this.resolveSource(image, { signal: abort, priority })
    )
  }

  /**
   * Reads or decodes the photo's source and keeps it in the LRU cache.
   * @param image - The photo.
   * @param opts - Cancellation and priority of the decode.
   * @param linearMissing - The caller already found no linear cache.
   * @returns The edit source, or null.
   */
  private async resolveSource(
    image: ImageRecord,
    opts: DecodeOptions = {},
    linearMissing = false
  ): Promise<EditSource | null> {
    const projectId = this.deps.projectId()
    if (!projectId) return null
    const source =
      (await this.readStoredPreview(projectId, image, linearMissing)) ??
      (await this.decodeAndCache(projectId, image, opts))
    if (source) this.remember(image, source)
    return source
  }

  /**
   * Decodes a RAW at half size to an editable linear image (ADR-0050); null when it can't (the photo stays view-only
   * until the final decode).
   * @param image - The photo.
   * @param signal - Aborted when the open is superseded.
   * @returns The interim linear image, or null.
   */
  private decodeInterim(image: ImageRecord, signal?: AbortSignal): Promise<LinearImage | null> {
    return join(this.interimInflight, image, signal, async (abort, priority) => {
      try {
        const original = await this.deps.originalBlob(image)
        if (!original) return null
        const file = new File([original], image.fileName, { type: image.mimeType })
        return (await decodeRawInterim(file, this.deps.previewSize(), { signal: abort, priority })).linear
      } catch {
        return null
      }
    })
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
  async open(image: ImageRecord, signal?: AbortSignal): Promise<OpenedSource | null> {
    const cached = this.sourceCache.get(image.id)
    if (cached) return { linear: cached.linear ?? null, bitmap: cached.bitmap, complete: Promise.resolve(cached) }

    const projectId = this.deps.projectId()
    if (!projectId) return null

    let checkedLinear = false
    if (hasLinearSource(image) && !this.inflight.has(image.id)) {
      const linear =
        this.prefetched.get(image.id) ?? (await this.deps.loadLinear(projectId, image).catch(() => null))
      if (signal?.aborted) return null
      if (linear) {
        this.prefetched.delete(image.id)
        const complete = join(this.inflight, image, undefined, async () => {
          const source = { bitmap: await displayBitmapOf(linear), linear }
          this.remember(image, source)
          return source
        }).catch(() => null)
        return { linear, bitmap: null, complete }
      }
      checkedLinear = true
    }
    // A cold RAW: the import-time preview shows at once, view-only (ADR-0050); the half-size decode makes it editable
    // and the full decode (the same load as below, so it is joined, aborted and prioritised like any other) follows.
    if (hasLinearSource(image)) {
      const preview = await readImportPreview(projectId, image)
      if (signal?.aborted) {
        preview?.close()
        return null
      }
      if (preview) {
        // A decode already running for this photo (a read-ahead) is the final one: it was promoted, and a half-size
        // decode would only queue behind it, so the photo stays view-only until it lands.
        const interim = this.inflight.has(image.id) ? Promise.resolve(null) : this.decodeInterim(image, signal)
        const complete = join(this.inflight, image, signal, async (abort, priority) => {
          await interim // one LibRaw at a time: the half-size result first, so the photo is editable sooner
          return this.resolveSource(image, { signal: abort, priority }, checkedLinear)
        }).catch(() => null)
        return { linear: null, bitmap: preview, preview: true, interim, complete }
      }
    }
    const source = await join(this.inflight, image, signal, (abort, priority) =>
      this.resolveSource(image, { signal: abort, priority }, checkedLinear)
    )
    return source
      ? { linear: source.linear ?? null, bitmap: source.bitmap, complete: Promise.resolve(source) }
      : null
  }

  /**
   * Gets a photo next to the open one ready so its open is quick (ADR-0050): a RAW's cached linear image is read into
   * memory; one without a cache is decoded in full (AHD) at background priority, unless the device is constrained,
   * where neighbours are only read from the cache. A foreground open of the photo promotes the decode and joins it; a
   * decode of another photo stops it.
   * @param image - The neighbouring photo.
   * @param signal - Aborted when the user has moved on and the photo is no longer a neighbour.
   * @returns When done.
   */
  async prefetch(image: ImageRecord, signal?: AbortSignal): Promise<void> {
    const projectId = this.deps.projectId()
    if (!projectId || !hasLinearSource(image) || this.sourceCache.has(image.id) || this.prefetched.has(image.id))
      return
    if (this.inflight.has(image.id) || signal?.aborted) return
    const linear = await this.deps.loadLinear(projectId, image).catch(() => null)
    if (signal?.aborted) return
    if (linear) {
      this.prefetched.set(image.id, linear)
      while (this.prefetched.size > MAX_PREFETCHED)
        this.prefetched.delete(this.prefetched.keys().next().value as string)
      return
    }
    if (this.deps.constrained() || this.inflight.has(image.id)) return
    await join(
      this.inflight,
      image,
      signal,
      (abort, priority) => this.resolveSource(image, { signal: abort, priority }, true),
      1
    ).catch(() => null)
  }

  /**
   * Brings an edited RAW's Library thumbnail up to date in the background: builds (or reads) its PV2 linear source,
   * fits its colour match to the camera preview (ADR-0032) and renders the thumbnail at once, before the linear cache
   * limit may drop the source again (ADR-0033). Used by the background warm-up; it never touches the in-memory cache
   * Develop reads.
   * @param image - The photo.
   * @param signal - Aborted when the warm-up is superseded.
   * @returns True when the photo was handled (false when the decode was stopped or failed).
   */
  async warm(image: ImageRecord, signal?: AbortSignal): Promise<boolean> {
    const projectId = this.deps.projectId()
    if (!projectId) return false
    const thumbnails = this.deps.thumbnails()
    if (!thumbnails) return false
    const { isCurrent, renderNow } = thumbnails
    if (isCurrent(image)) return true
    const linear = await this.deps.loadLinear(projectId, image).catch(() => null)
    if (linear) {
      await this.deps.storeLook(image, linear, projectId)
      await renderNow(this.latestRecord(image)).catch(() => false)
      return true
    }
    // Background priority: a photo somebody opens goes first, and a running warm-up decode is stopped for it.
    const source = await this.decodeAndCache(projectId, image, { signal, priority: { level: 1 } }, false)
    if (!source) return false
    try {
      // The cache first (the thumbnail renders from it), then the match, then one render in the camera's look.
      await this.cachePreview(projectId, image, source, false)
      if (source.linear) await this.deps.storeLook(image, source.linear, projectId)
      await renderNow(this.latestRecord(image)).catch(() => false)
    } finally {
      source.bitmap.close()
    }
    return true
  }

  /**
   * The bitmap Develop's 8-bit consumers use (Auto, Auto WB, AI masks, Upright, AI Enhance): for a PV2 RAW, its as-shot
   * display rendering in the photo's own camera look (ADR-0032) — the open source's bitmap is rendered before the match
   * is known, so a matched photo gets its own rendering (cached per photo and match). The bitmap belongs to the cache:
   * a caller that reads it across an `await` holds it (`holdBitmap`).
   * @param image - The photo.
   * @returns The bitmap, or null when the photo can't be loaded.
   */
  async bitmapFor(image: ImageRecord): Promise<ImageBitmap | null> {
    const source = await this.load(image)
    if (!source) return null
    const match = this.latestRecord(image).editSettings.cameraProfile.match
    if (!source.linear || !match) return source.bitmap
    const key = JSON.stringify(match)
    let entry = this.matchedBitmaps.get(image.id)
    if (entry?.key !== key) {
      this.dropMatchedBitmap(image.id)
      entry = { key, bitmap: renderDisplayBitmap(source.linear, match) }
      this.matchedBitmaps.set(image.id, entry)
    }
    const bitmap = await entry.bitmap.catch(() => source.bitmap)
    // Evicted while it was being rendered: that bitmap is closed, so start over.
    return this.matchedBitmaps.get(image.id) === entry ? bitmap : this.bitmapFor(image)
  }

  /**
   * Closes and forgets a photo's matched 8-bit rendering.
   * @param imageId - The photo id.
   */
  private dropMatchedBitmap(imageId: string): void {
    void this.matchedBitmaps
      .get(imageId)
      ?.bitmap.then(closeBitmap)
      .catch(() => undefined)
    this.matchedBitmaps.delete(imageId)
  }

  /**
   * Forgets a photo's cached edit source and closes its bitmaps (one still held closes when it is released).
   * @param imageId - The photo id.
   */
  evict(imageId: string): void {
    const source = this.sourceCache.get(imageId)
    if (source) closeBitmap(source.bitmap)
    this.sourceCache.delete(imageId)
    this.dropMatchedBitmap(imageId)
  }

  /** Frees every cached source (the project was closed). */
  dispose(): void {
    for (const id of [...this.sourceCache.keys(), ...this.matchedBitmaps.keys()]) this.evict(id)
    this.prefetched.clear()
  }
}
