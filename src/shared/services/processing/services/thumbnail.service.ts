/**
 * Keeps the library grid, filmstrip and compare view showing the SAME pixels as
 * the Develop loupe, without a worker pool and without touching import speed.
 *
 * How: a thumbnail is content-addressed as `${id}.${sig}.jpg`, where `sig` is
 * the image's renderSignature. A cell resolves the generation that exists; when
 * the record's signature moves ahead (any edit, including an off-screen batch
 * Auto-Sync), the cell enqueues a regeneration. Regeneration is lazy — only for
 * cells currently on screen — drained on idle at concurrency 1, and never while
 * an import/export is running. The source is always the persisted preview that
 * Develop itself renders from, so parity is structural; a RAW that has no
 * demosaic preview yet (never opened in Develop) is left on its fast camera-JPEG
 * thumbnail and self-heals the first time it is opened — except after a batch
 * sync, where sync-refresh.service builds the preview and renders at once.
 *
 * Amended by ADR-0048: thumbnail-freshness.service also enqueues every edited photo whose generation is behind
 * (mounted or not); a failed render is retried with a backoff (3 tries per `id:sig`) instead of being given up for
 * the session; an edited PV2 RAW whose linear cache was evicted is decoded again at background priority.
 */

import {
  displayThumbName,
  isPv2Raw,
  renderSignature,
  SOURCE_SIG,
  type ImageRecord
} from "@/shared/entities/image-record"
import { loadCachedLinear } from "./linear-cache.service"
import { serialQueue } from "@/core/helpers"
import { storage } from "@/core/storage/services"
import { useAppStore } from "@/app/stores"
import type { Renderer } from "@/core/render/types"
import { createRendererLease } from "@/core/render/services"
import { previewAssetName } from "./preview-asset.service"
import { generateThumbnails } from "@/core/codecs/decode/helpers"
import { renderRecordToCanvas } from "./render-image.service"
import { CAPTURE_MAX, DISPLAY_SIZES, NEEDS_LINEAR, SKIPPED } from "@/shared/services/processing/constants"
import type { Job } from "@/shared/services/processing/types"
import type { LinearImage } from "@/core/color/types"
import { shouldMatch, storePhotoLook } from "./photo-match.service"
import { warmEditSource } from "./preview-loader.service"
import { setThumbnailPort } from "./thumbnail-port.service"
import { importProfile } from "@/shared/services/catalog/helpers/import-profile.helpers"
import { FAILURE_BACKOFF_MS, MAX_FAILURES } from "../constants"

const stack: string[] = []
/** `${id}:${sig}` left on its camera JPEG; not queued again until `invalidateThumbnail` (first Develop open). */
const skipped = new Set<string>()

// -- Singleton offscreen renderer (amortizes the WebGL2 context + 6-program
//    GLSL compile; one instance respects the live-context cap). ----------------
const lease = createRendererLease({
  width: CAPTURE_MAX,
  height: CAPTURE_MAX,
  preference: () => useAppStore.getState().ui.gpuBackend
})
let cpuCanvas: OffscreenCanvas | null = null

/**
 * Lazily creates the shared offscreen renderer (WebGPU/WebGL2 per preference).
 * @returns The renderer, or null.
 */
const ensureRenderer = (): Promise<Renderer | null> => lease.acquire()

/**
 * The canvas to render thumbnails into: the GPU lease's, or a 2D one for the CPU path.
 * @param available - Whether a GPU renderer exists.
 * @returns The canvas.
 */
function outputCanvas(available: boolean): OffscreenCanvas {
  if (available) return lease.canvas!
  // The GL context owns the lease canvas; the 2D fallback needs its own surface.
  cpuCanvas ??= new OffscreenCanvas(CAPTURE_MAX, CAPTURE_MAX)
  return cpuCanvas
}

/**
 * Drops AI-mask textures a job registered, so they never bleed into the next.
 * @param image - The photo just rendered.
 */
function clearMaskTextures(image: ImageRecord): void {
  const renderer = lease.peek()
  if (!renderer) return
  for (const mask of image.masks) {
    if (mask.kind.startsWith("ai-") && renderer.hasMaskBitmap(mask.id)) {
      renderer.setMaskBitmap(mask.id, null)
    }
  }
}

/**
 * Whether a project is (still) the open one.
 * @param projectId - The project id.
 * @returns True when it is.
 */
const isOpen = (projectId: string | null): boolean => useAppStore.getState().catalog.projectId === projectId

/**
 * Regenerates every display size for one image from its persisted preview and
 * records the new generation. Returns false (a no-op) when the preview is
 * absent — a cold RAW with no demosaic — so the caller can stop retrying it. Also when another project was opened
 * since the request: its record must not get this photo's generation.
 * @param requested - The photo (its latest record is used).
 * @param projectId - The project it was requested in.
 * @returns True when new thumbnails were written; NEEDS_LINEAR when a PV2 RAW has no linear source to render from.
 */
async function regenerate(
  requested: ImageRecord,
  projectId: string | null
): Promise<boolean | typeof NEEDS_LINEAR> {
  if (!projectId || !isOpen(projectId)) return false
  /**
   * The photo's record as it is now (a fit may have just changed it).
   * @returns The record.
   */
  const latest = (): ImageRecord =>
    useAppStore.getState().catalog.images.find(i => i.id === requested.id) ?? requested
  let image = latest()

  // A PV2 RAW not yet matched to its camera preview (ADR-0032) is fitted first: its thumbnail never shows the bundled
  // profile in place of the camera's look. Until it can be fitted (no linear source yet, or Develop has it open and
  // fits it there), the camera JPEG stays.
  let linear: LinearImage | null = null
  if (shouldMatch(image)) {
    linear = await loadCachedLinear(projectId, image)
    if (linear) await storePhotoLook(image, linear, projectId)
    image = latest()
    if (shouldMatch(image)) return NEEDS_LINEAR
  }

  const sig = renderSignature(image)
  if (sig === SOURCE_SIG) return false // import thumbnail already matches
  if (useAppStore.getState().catalog.thumbSigs[image.id] === sig) return true // the fit changed nothing to render

  // Source is the SAME preview Develop renders from — never decodeRawFull, so a
  // never-opened RAW does not pay a multi-second demosaic just for a thumbnail.
  const previewBlob = await storage.readAsset(projectId, "previews", previewAssetName(image), "preview")
  if (!previewBlob) return false

  let source: ImageBitmap
  try {
    source = await createImageBitmap(previewBlob)
  } catch {
    return false
  }

  try {
    const r = await ensureRenderer()
    const available = r?.isAvailable ?? false
    const canvas = outputCanvas(available)
    if (r) {
      // PV2 RAW: render from the same linear source as Develop, so Library matches it (ADR-0024).
      if (isPv2Raw(image) && available) {
        linear ??= await loadCachedLinear(projectId, image)
        // Its linear source was dropped by the cache limit (ADR-0033): the 8-bit preview would draw the edits with the
        // display-referred maths, not Develop's. The thumbnail on disk stays until the RAW is decoded again.
        if (!linear) return NEEDS_LINEAR
      }
      await renderRecordToCanvas(r, canvas, source, image, {
        applyCrop: true,
        maxDim: CAPTURE_MAX,
        linear: available ? linear : null
      })
    } else {
      return false
    }

    // A WebGPU canvas can't be snapshotted with createImageBitmap; ask the
    // renderer (GPU-buffer readback). The CPU fallback drew into a 2D canvas,
    // which reads back normally.
    const rendered = available ? await r.snapshot() : await createImageBitmap(canvas)
    if (!rendered) return false
    const thumbs = await generateThumbnails(rendered, DISPLAY_SIZES)
    rendered.close()
    if (!isOpen(projectId)) return false

    const fileName = displayThumbName(image.id, sig)
    for (const thumb of thumbs) {
      await storage.writeAsset(projectId, "thumbnails", fileName, thumb.blob, thumb.name as "sm" | "md" | "lg")
    }

    if (!isOpen(projectId)) return false // the files stay: the photo's next render in its own project replaces them

    // Retire the generation this one replaces (never the legacy SOURCE file,
    // which stays as the "unedited" fallback for a reset-to-zero photo).
    const prevSig = useAppStore.getState().catalog.thumbSigs[image.id]
    useAppStore.getState().catalog.setThumbSig(image.id, sig)
    if (prevSig && prevSig !== SOURCE_SIG && prevSig !== sig) {
      await storage.deleteThumbGeneration(projectId, displayThumbName(image.id, prevSig))
    }
    return true
  } finally {
    source.close()
    clearMaskTextures(image)
  }
}

/**
 * Whether the thumbnail on disk shows the photo as it is now: the record's signature, and (a PV2 RAW) its camera match
 * tried — a RAW still on the bundled profile's look, or on its camera JPEG only for want of a match, is not current.
 * @param image - The photo.
 * @param onDisk - The signature of the generation on disk.
 * @returns True when nothing is to be rendered.
 */
export function isThumbnailCurrent(
  image: ImageRecord,
  onDisk = useAppStore.getState().catalog.thumbSigs[image.id] ?? SOURCE_SIG
): boolean {
  return renderSignature(image) === onDisk && !shouldMatch(image)
}

/** One render at a time on the shared renderer — the idle queue and renderThumbnailNow both go through here. */
const serial = serialQueue()

/**
 * Regenerates a thumbnail, decoding an evicted RAW again at background priority when its linear source is gone
 * (warmEditSource renders through renderThumbnailNow, so this must run outside the serial chain). A constrained
 * device does it only for a photo on screen, never in bulk.
 * @param image - The photo.
 * @param visible - Whether a cell showing it is mounted.
 * @returns True when the thumbnail now matches the record.
 */
async function refresh(image: ImageRecord, visible: boolean): Promise<boolean | typeof SKIPPED> {
  const projectId = useAppStore.getState().catalog.projectId
  const result = await serial(() => regenerate(image, projectId))
  if (result !== NEEDS_LINEAR) return result
  if (!isOpen(projectId)) return false
  // An unedited RAW keeps its camera JPEG until it is opened (ADR-0033 decision 1): never decoded for a thumbnail.
  if (!(image.isRaw && image.processed)) return SKIPPED
  if (importProfile().concurrency === 1 && !visible) return false
  await warmEditSource(image)
  return isThumbnailCurrent(latestOf(image))
}

/**
 * The photo's record as it is now in the catalog.
 * @param image - A record of the photo.
 * @returns The current record (the argument when it left the catalog).
 */
function latestOf(image: ImageRecord): ImageRecord {
  return useAppStore.getState().catalog.images.find(i => i.id === image.id) ?? image
}

/**
 * Renders an image's thumbnail now (not on idle, not only while on screen) — for batch edits that must show
 * their result, e.g. Sync Settings. The caller must have made the preview available (see loadEditSource).
 * @param image - The photo, as it is now in the catalog.
 * @returns True when the thumbnail matches the record.
 */
export async function renderThumbnailNow(image: ImageRecord): Promise<boolean> {
  if (isThumbnailCurrent(image)) return true
  return (await refresh(image, true)) === true
}

const jobs = new Map<string, Job>() // LIFO: the last row scrolled to rest drains first
/** `${id}:${sig}` → definite failures so far and when the next try is allowed; at MAX_FAILURES it is left alone. */
const failures = new Map<string, { count: number; nextAt: number }>()
let draining = false

/**
 * Runs a callback when the browser is idle (or soon, without requestIdleCallback).
 * @param cb - The callback.
 */
function idle(cb: () => void): void {
  const ric = (globalThis as { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback
  if (ric) ric(cb)
  else setTimeout(cb, 16)
}

/**
 * Whether an import or export is running.
 * @returns True when one is.
 */
function hasRunningOperation(): boolean {
  // Gate on a RUNNING op, not an empty list — completeOperation leaves finished
  // ops in the array as {state:'done'}, so "empty" never becomes true again.
  return useAppStore.getState().status.operations.some(op => op.state === "running" && !op.background)
}

/** Regenerates one queued thumbnail per idle slot, backing off while an import or export runs. */
function pump(): void {
  idle(async () => {
    if (hasRunningOperation()) {
      // An import/export is stressing the main thread; try again shortly.
      setTimeout(pump, 500)
      return
    }
    let id: string | undefined
    while ((id = stack.pop())) {
      if (jobs.has(id)) break // skip ids released (scrolled away) before their turn
    }
    if (!id) {
      draining = false
      return
    }
    const job = jobs.get(id)!
    const image = latestOf(job.image)
    const key = `${id}:${renderSignature(image)}`
    let ok: boolean | typeof SKIPPED = true
    try {
      // renderThumbnailNow may have produced this generation while the job waited.
      if (!isThumbnailCurrent(image)) ok = await refresh(image, job.refs > 0)
    } catch {
      ok = false // a failed regen leaves the stale thumbnail in place — never blank
    }
    if (ok === SKIPPED) skipped.add(key)
    else if (!ok) recordFailure(key, id)
    else failures.delete(key)
    // An edit that landed while this one rendered keeps the job for another round.
    const now = jobs.get(id)
    if (now && renderSignature(latestOf(now.image)) !== renderSignature(image)) stack.push(id)
    else jobs.delete(id)
    pump()
  })
}

/**
 * Counts a definite failure of one `id:sig` and, while tries remain, re-requests it after the backoff.
 * @param key - `${id}:${sig}`.
 * @param id - The photo id.
 */
function recordFailure(key: string, id: string): void {
  const count = (failures.get(key)?.count ?? 0) + 1
  const delay = FAILURE_BACKOFF_MS[Math.min(count, FAILURE_BACKOFF_MS.length) - 1]
  failures.set(key, { count, nextAt: Date.now() + delay })
  if (count >= MAX_FAILURES) return
  setTimeout(() => {
    const image = useAppStore.getState().catalog.images.find(i => i.id === id)
    if (image) requestThumbnail(image, true) // pinned: a retry is wanted whether or not its cell is still on screen
  }, delay)
}

/** Starts draining the queue unless it already is. */
function scheduleDrain(): void {
  if (draining) return
  draining = true
  pump()
}

/**
 * Marks an image's thumbnail as wanted (call on cell mount, or pinned from the freshness service). Enqueues a
 * regeneration only if the stored generation is behind the record and this `id:sig` has not used up its retries or
 * is still backing off after a failure.
 * @param image - The photo.
 * @param pinned - Keep the job when the cell scrolls away (a request not tied to a mounted cell).
 */
export function requestThumbnail(image: ImageRecord, pinned = false): void {
  const sig = renderSignature(image)
  if (sig === SOURCE_SIG) return
  if (isThumbnailCurrent(image)) return
  if (skipped.has(`${image.id}:${sig}`)) return
  const failed = failures.get(`${image.id}:${sig}`)
  if (failed && (failed.count >= MAX_FAILURES || Date.now() < failed.nextAt)) return

  const existing = jobs.get(image.id)
  if (existing) {
    if (pinned) existing.pinned = true
    else existing.refs++
    existing.image = image // keep the freshest record identity
    return
  }
  jobs.set(image.id, { image, refs: pinned ? 0 : 1, pinned })
  stack.push(image.id)
  scheduleDrain()
}

/**
 * Clears the failure count for an image and re-enqueues it — call when new source pixels appear that a prior
 * regeneration could not use (a cold RAW whose demosaic preview was just cached by the first Develop open).
 * @param image - The photo.
 */
export function invalidateThumbnail(image: ImageRecord): void {
  const prefix = `${image.id}:`
  for (const key of failures.keys()) {
    if (key.startsWith(prefix)) failures.delete(key)
  }
  for (const key of skipped) {
    if (key.startsWith(prefix)) skipped.delete(key)
  }
  requestThumbnail(image)
}

/**
 * Balances requestThumbnail (call on cell unmount). Drops undrained, unpinned jobs.
 * @param imageId - The photo id.
 */
export function releaseThumbnail(imageId: string): void {
  const job = jobs.get(imageId)
  if (!job) return
  job.refs--
  if (job.refs <= 0 && !job.pinned) jobs.delete(imageId) // scrolled away before its turn — skip it
}

/** Drops the waiting thumbnails and frees the offscreen renderer once the running one ended (call on project close). */
export function disposeThumbnailRenderer(): void {
  void serial(() => {
    lease.dispose()
    cpuCanvas = null
  })
  jobs.clear()
  stack.length = 0
  failures.clear()
  skipped.clear()
}

setThumbnailPort({ invalidate: invalidateThumbnail, isCurrent: isThumbnailCurrent, renderNow: renderThumbnailNow })
