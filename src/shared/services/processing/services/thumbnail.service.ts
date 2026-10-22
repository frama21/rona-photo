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
 */

import {
  displayThumbName,
  isPv2Raw,
  renderSignature,
  SOURCE_SIG,
  type ImageRecord
} from "@/shared/entities/image-record"
import { loadCachedLinear } from "./linear-cache.service"
import { storage } from "@/core/storage/services/storage.service"
import { useAppStore } from "@/app/stores"
import type { Renderer } from "@/core/render/types/renderer.types"
import { createRendererLease } from "@/core/render/helpers/renderer-lease.helper"
import { previewAssetName } from "./preview-asset.service"
import { generateThumbnails } from "@/core/codecs/decode/helpers/thumbnail-generator.helper"
import { renderRecordToCanvas } from "./render-image.service"
import { DISPLAY_SIZES, CAPTURE_MAX } from "@/shared/services/processing/constants/thumbnail.constant"
import type { Job } from "@/shared/services/processing/types/thumbnail.types"
import type { LinearImage } from "@/core/color/types/raw-color.types"
import { shouldMatch, storePhotoLook } from "./photo-match.service"

const stack: string[] = []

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
 * Regenerates every display size for one image from its persisted preview and
 * records the new generation. Returns false (a no-op) when the preview is
 * absent — a cold RAW with no demosaic — so the caller can stop retrying it.
 * @param requested - The photo (its latest record is used).
 * @returns True when new thumbnails were written.
 */
async function regenerate(requested: ImageRecord): Promise<boolean> {
  const projectId = useAppStore.getState().catalog.projectId
  if (!projectId) return false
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
    if (linear) await storePhotoLook(image, linear)
    image = latest()
    if (shouldMatch(image)) return false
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
        if (!linear) return false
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

    const fileName = displayThumbName(image.id, sig)
    for (const thumb of thumbs) {
      await storage.writeAsset(projectId, "thumbnails", fileName, thumb.blob, thumb.name as "sm" | "md" | "lg")
    }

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
let serial: Promise<unknown> = Promise.resolve()

/**
 * Regenerates an image's thumbnail after any render already in flight.
 * @param image - The photo.
 * @returns True when new thumbnails were written.
 */
function regenerateSerial(image: ImageRecord): Promise<boolean> {
  const run = serial.then(() => regenerate(image))
  serial = run.catch(() => undefined)
  return run
}

/**
 * Renders an image's thumbnail now (not on idle, not only while on screen) — for batch edits that must show
 * their result, e.g. Sync Settings. The caller must have made the preview available (see loadEditSource).
 * @param image - The photo, as it is now in the catalog.
 * @returns True when the thumbnail matches the record.
 */
export async function renderThumbnailNow(image: ImageRecord): Promise<boolean> {
  if (isThumbnailCurrent(image)) return true
  attempted.add(`${image.id}:${renderSignature(image)}`)
  return regenerateSerial(image)
}

const jobs = new Map<string, Job>() // LIFO: the last row scrolled to rest drains first
/** `${id}:${sig}` already attempted this session — stops cold-RAW re-queue storms. */
const attempted = new Set<string>()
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
    const sig = renderSignature(job.image)
    attempted.add(`${id}:${sig}`)
    try {
      // renderThumbnailNow may have produced this generation while the job waited.
      if (!isThumbnailCurrent(job.image)) await regenerateSerial(job.image)
    } catch {
      // A failed regen leaves the stale thumbnail in place — never blank.
    }
    jobs.delete(id)
    pump()
  })
}

/** Starts draining the queue unless it already is. */
function scheduleDrain(): void {
  if (draining) return
  draining = true
  pump()
}

/**
 * Marks an image's thumbnail as wanted (call on cell mount). Enqueues a
 * regeneration only if the stored generation is behind the record and this
 * exact signature has not already been attempted this session.
 * @param image - The photo.
 */
export function requestThumbnail(image: ImageRecord): void {
  const sig = renderSignature(image)
  if (sig === SOURCE_SIG) return
  if (isThumbnailCurrent(image)) return
  if (attempted.has(`${image.id}:${sig}`)) return

  const existing = jobs.get(image.id)
  if (existing) {
    existing.refs++
    existing.image = image // keep the freshest record identity
    return
  }
  jobs.set(image.id, { image, refs: 1 })
  stack.push(image.id)
  scheduleDrain()
}

/**
 * Clears the "already attempted" guard for an image and re-enqueues it — call
 * when new source pixels appear that a prior regeneration could not use. In
 * practice: a cold RAW whose demosaic preview was just cached by the first
 * Develop open. Without this it would stay on its camera-JPEG thumbnail until
 * edited, because the no-op attempt had blocked any retry of the same signature.
 * @param image - The photo.
 */
export function invalidateThumbnail(image: ImageRecord): void {
  const prefix = `${image.id}:`
  for (const key of attempted) {
    if (key.startsWith(prefix)) attempted.delete(key)
  }
  requestThumbnail(image)
}

/**
 * Balances requestThumbnail (call on cell unmount). Drops undrained jobs.
 * @param imageId - The photo id.
 */
export function releaseThumbnail(imageId: string): void {
  const job = jobs.get(imageId)
  if (!job) return
  job.refs--
  if (job.refs <= 0) jobs.delete(imageId) // scrolled away before its turn — skip it
}

/** Frees the offscreen renderer (call on project close). */
export function disposeThumbnailRenderer(): void {
  lease.dispose()
  cpuCanvas = null
  jobs.clear()
  stack.length = 0
  attempted.clear()
}
