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
} from "@/core/entities/image-record"
import { serialQueue } from "@/core/helpers"
import { storage } from "@/core/storage/services"
import { generateThumbnails } from "@/core/codecs/decode/helpers"
import type { LinearImage } from "@/core/color/types"
import { previewAssetName, shouldMatch } from "../helpers"
import { renderRecordToCanvas } from "./record-render.service"
import { createRendererLease } from "./renderer-lease.service"
import type { Job, Renderer, RendererLease, ThumbnailQueueDeps } from "@/core/render/types"
import {
  CAPTURE_MAX,
  DISPLAY_SIZES,
  FAILURE_BACKOFF_MS,
  MAX_FAILURES,
  NEEDS_LINEAR,
  SKIPPED
} from "@/core/render/constants"

/**
 * Runs a callback when the browser is idle (or soon, without requestIdleCallback).
 * @param cb - The callback.
 */
function idle(cb: () => void): void {
  const ric = (globalThis as { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback
  if (ric) ric(cb)
  else setTimeout(cb, 16)
}

/** Renders and records thumbnails: on request, on idle, one at a time on one shared offscreen renderer. */
export class ThumbnailQueue {
  private readonly stack: string[] = []
  /** `${id}:${sig}` left on its camera JPEG; not queued again until `invalidate` (first Develop open). */
  private readonly skipped = new Set<string>()
  /** Singleton offscreen renderer: amortizes the context and shader compile and respects the live-context cap. */
  private readonly lease: RendererLease
  private cpuCanvas: OffscreenCanvas | null = null
  /** One render at a time on the shared renderer — the idle queue and `renderNow` both go through here. */
  private readonly serial = serialQueue()
  private readonly jobs = new Map<string, Job>() // LIFO: the last row scrolled to rest drains first
  /** `${id}:${sig}` → definite failures so far and when the next try is allowed; at MAX_FAILURES it is left alone. */
  private readonly failures = new Map<string, { count: number; nextAt: number }>()
  private draining = false

  constructor(private readonly deps: ThumbnailQueueDeps) {
    this.lease = createRendererLease({
      width: CAPTURE_MAX,
      height: CAPTURE_MAX,
      preference: () => deps.gpuPreference()
    })
  }

  /**
   * The canvas to render thumbnails into: the GPU lease's, or a 2D one for the CPU path.
   * @param available - Whether a GPU renderer exists.
   * @returns The canvas.
   */
  private outputCanvas(available: boolean): OffscreenCanvas {
    if (available) return this.lease.canvas!
    // The GL context owns the lease canvas; the 2D fallback needs its own surface.
    this.cpuCanvas ??= new OffscreenCanvas(CAPTURE_MAX, CAPTURE_MAX)
    return this.cpuCanvas
  }

  /**
   * Drops AI-mask textures a job registered, so they never bleed into the next.
   * @param image - The photo just rendered.
   */
  private clearMaskTextures(image: ImageRecord): void {
    const renderer = this.lease.peek()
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
  private isOpen(projectId: string | null): boolean {
    return this.deps.projectId() === projectId
  }

  /**
   * The photo's record as it is now in the catalog.
   * @param image - A record of the photo.
   * @returns The current record (the argument when it left the catalog).
   */
  private latestOf(image: ImageRecord): ImageRecord {
    return this.deps.record(image.id) ?? image
  }

  /**
   * Regenerates every display size for one image from its persisted preview and
   * records the new generation. Returns false (a no-op) when the preview is
   * absent — a cold RAW with no demosaic — so the caller can stop retrying it. Also when another project was opened
   * since the request: its record must not get this photo's generation.
   * @param requested - The photo (its latest record is used).
   * @param projectId - The project it was requested in.
   * @returns True when new thumbnails were written; NEEDS_LINEAR when a PV2 RAW has no linear source to render from.
   */
  private async regenerate(
    requested: ImageRecord,
    projectId: string | null
  ): Promise<boolean | typeof NEEDS_LINEAR> {
    if (!projectId || !this.isOpen(projectId)) return false
    let image = this.latestOf(requested)

    // A PV2 RAW not yet matched to its camera preview (ADR-0032) is fitted first: its thumbnail never shows the bundled
    // profile in place of the camera's look. Until it can be fitted (no linear source yet, or Develop has it open and
    // fits it there), the camera JPEG stays.
    let linear: LinearImage | null = null
    if (shouldMatch(image)) {
      linear = await this.deps.loadLinear(projectId, image)
      if (linear) await this.deps.storeLook(image, linear, projectId)
      image = this.latestOf(requested) // the fit may have just changed it
      if (shouldMatch(image)) return NEEDS_LINEAR
    }

    const sig = renderSignature(image)
    if (sig === SOURCE_SIG) return false // import thumbnail already matches
    if (this.deps.generation(image.id) === sig) return true // the fit changed nothing to render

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
      const r: Renderer | null = await this.lease.acquire()
      const available = r?.isAvailable ?? false
      const canvas = this.outputCanvas(available)
      if (r) {
        // PV2 RAW: render from the same linear source as Develop, so Library matches it (ADR-0024).
        if (isPv2Raw(image) && available) {
          linear ??= await this.deps.loadLinear(projectId, image)
          // Its linear source was dropped by the cache limit (ADR-0033): the 8-bit preview would draw the edits with
          // the display-referred maths, not Develop's. The thumbnail on disk stays until the RAW is decoded again.
          if (!linear) return NEEDS_LINEAR
        }
        await renderRecordToCanvas(r, canvas, source, image, {
          applyCrop: true,
          maxDim: CAPTURE_MAX,
          linear: available ? linear : null,
          projectId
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
      if (!this.isOpen(projectId)) return false

      const fileName = displayThumbName(image.id, sig)
      for (const thumb of thumbs) {
        await storage.writeAsset(projectId, "thumbnails", fileName, thumb.blob, thumb.name as "sm" | "md" | "lg")
      }

      if (!this.isOpen(projectId)) return false // the files stay: the photo's next render in its project replaces them

      // Retire the generation this one replaces (never the legacy SOURCE file,
      // which stays as the "unedited" fallback for a reset-to-zero photo).
      const prevSig = this.deps.generation(image.id)
      this.deps.setGeneration(image.id, sig)
      if (prevSig && prevSig !== SOURCE_SIG && prevSig !== sig) {
        await storage.deleteThumbGeneration(projectId, displayThumbName(image.id, prevSig))
      }
      return true
    } finally {
      source.close()
      this.clearMaskTextures(image)
    }
  }

  /**
   * Whether the thumbnail on disk shows the photo as it is now: the record's signature, and (a PV2 RAW) its camera
   * match tried — a RAW still on the bundled profile's look, or on its camera JPEG only for want of a match, is not
   * current.
   * @param image - The photo.
   * @param onDisk - The signature of the generation on disk.
   * @returns True when nothing is to be rendered.
   */
  isCurrent(image: ImageRecord, onDisk = this.deps.generation(image.id) ?? SOURCE_SIG): boolean {
    return renderSignature(image) === onDisk && !shouldMatch(image)
  }

  /**
   * Regenerates a thumbnail, decoding an evicted RAW again at background priority when its linear source is gone
   * (`warm` renders through `renderNow`, so this must run outside the serial chain). A constrained device does it only
   * for a photo on screen, never in bulk.
   * @param image - The photo.
   * @param visible - Whether a cell showing it is mounted.
   * @returns True when the thumbnail now matches the record.
   */
  private async refresh(image: ImageRecord, visible: boolean): Promise<boolean | typeof SKIPPED> {
    const projectId = this.deps.projectId()
    const result = await this.serial(() => this.regenerate(image, projectId))
    if (result !== NEEDS_LINEAR) return result
    if (!this.isOpen(projectId)) return false
    // An unedited RAW keeps its camera JPEG until it is opened (ADR-0033 decision 1): never decoded for a thumbnail.
    if (!(image.isRaw && image.processed)) return SKIPPED
    if (this.deps.constrained() && !visible) return false
    await this.deps.warm(image)
    return this.isCurrent(this.latestOf(image))
  }

  /**
   * Renders an image's thumbnail now (not on idle, not only while on screen) — for batch edits that must show
   * their result, e.g. Sync Settings. The caller must have made the preview available (see `EditSourceLoader.load`).
   * @param image - The photo, as it is now in the catalog.
   * @returns True when the thumbnail matches the record.
   */
  async renderNow(image: ImageRecord): Promise<boolean> {
    if (this.isCurrent(image)) return true
    return (await this.refresh(image, true)) === true
  }

  /** Regenerates one queued thumbnail per idle slot, backing off while other work runs. */
  private pump(): void {
    idle(async () => {
      if (this.deps.busy()) {
        // An import/export is stressing the main thread; try again shortly.
        setTimeout(() => this.pump(), 500)
        return
      }
      let id: string | undefined
      while ((id = this.stack.pop())) {
        if (this.jobs.has(id)) break // skip ids released (scrolled away) before their turn
      }
      if (!id) {
        this.draining = false
        return
      }
      const job = this.jobs.get(id)!
      const image = this.latestOf(job.image)
      const key = `${id}:${renderSignature(image)}`
      let ok: boolean | typeof SKIPPED = true
      try {
        // renderNow may have produced this generation while the job waited.
        if (!this.isCurrent(image)) ok = await this.refresh(image, job.refs > 0)
      } catch {
        ok = false // a failed regen leaves the stale thumbnail in place — never blank
      }
      if (ok === SKIPPED) this.skipped.add(key)
      else if (!ok) this.recordFailure(key, id)
      else this.failures.delete(key)
      // An edit that landed while this one rendered keeps the job for another round.
      const now = this.jobs.get(id)
      if (now && renderSignature(this.latestOf(now.image)) !== renderSignature(image)) this.stack.push(id)
      else this.jobs.delete(id)
      this.pump()
    })
  }

  /**
   * Counts a definite failure of one `id:sig` and, while tries remain, re-requests it after the backoff.
   * @param key - `${id}:${sig}`.
   * @param id - The photo id.
   */
  private recordFailure(key: string, id: string): void {
    const count = (this.failures.get(key)?.count ?? 0) + 1
    const delay = FAILURE_BACKOFF_MS[Math.min(count, FAILURE_BACKOFF_MS.length) - 1]
    this.failures.set(key, { count, nextAt: Date.now() + delay })
    if (count >= MAX_FAILURES) return
    setTimeout(() => {
      const image = this.deps.record(id)
      if (image) this.request(image, true) // pinned: a retry is wanted whether or not its cell is still on screen
    }, delay)
  }

  /** Starts draining the queue unless it already is. */
  private scheduleDrain(): void {
    if (this.draining) return
    this.draining = true
    this.pump()
  }

  /**
   * Marks an image's thumbnail as wanted (call on cell mount, or pinned from the freshness service). Enqueues a
   * regeneration only if the stored generation is behind the record and this `id:sig` has not used up its retries or
   * is still backing off after a failure.
   * @param image - The photo.
   * @param pinned - Keep the job when the cell scrolls away (a request not tied to a mounted cell).
   */
  request(image: ImageRecord, pinned = false): void {
    const sig = renderSignature(image)
    if (sig === SOURCE_SIG) return
    if (this.isCurrent(image)) return
    if (this.skipped.has(`${image.id}:${sig}`)) return
    const failed = this.failures.get(`${image.id}:${sig}`)
    if (failed && (failed.count >= MAX_FAILURES || Date.now() < failed.nextAt)) return

    const existing = this.jobs.get(image.id)
    if (existing) {
      if (pinned) existing.pinned = true
      else existing.refs++
      existing.image = image // keep the freshest record identity
      return
    }
    this.jobs.set(image.id, { image, refs: pinned ? 0 : 1, pinned })
    this.stack.push(image.id)
    this.scheduleDrain()
  }

  /**
   * Clears the failure count for an image and re-enqueues it — call when new source pixels appear that a prior
   * regeneration could not use (a cold RAW whose demosaic preview was just cached by the first Develop open).
   * @param image - The photo.
   */
  invalidate(image: ImageRecord): void {
    const prefix = `${image.id}:`
    for (const key of this.failures.keys()) {
      if (key.startsWith(prefix)) this.failures.delete(key)
    }
    for (const key of this.skipped) {
      if (key.startsWith(prefix)) this.skipped.delete(key)
    }
    this.request(image)
  }

  /**
   * Balances `request` (call on cell unmount). Drops undrained, unpinned jobs.
   * @param imageId - The photo id.
   */
  release(imageId: string): void {
    const job = this.jobs.get(imageId)
    if (!job) return
    job.refs--
    if (job.refs <= 0 && !job.pinned) this.jobs.delete(imageId) // scrolled away before its turn — skip it
  }

  /** Drops the waiting thumbnails and frees the offscreen renderer once the running one ended (on project close). */
  dispose(): void {
    void this.serial(() => {
      this.lease.dispose()
      this.cpuCanvas = null
    })
    this.jobs.clear()
    this.stack.length = 0
    this.failures.clear()
    this.skipped.clear()
  }
}
