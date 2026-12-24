/**
 * Renders one photo's thumbnail generation from the preview Develop renders from, on one shared offscreen renderer,
 * and records it.
 */

import {
  displayThumbName,
  isPv2Raw,
  renderSignature,
  SOURCE_SIG,
  type ImageRecord
} from "@/core/entities/image-record"
import { storage } from "@/core/storage/services"
import { generateThumbnails } from "@/core/codecs/decode/helpers"
import { rawDecodeFailed } from "@/core/codecs/decode/services"
import type { LinearImage } from "@/core/color/types"
import { readCachedDisplay } from "./display-source.service"
import { previewAssetName, shouldMatch } from "../helpers"
import { renderRecordToCanvas } from "./record-render.service"
import { createRendererLease } from "./renderer-lease.service"
import type { Renderer, RendererLease, ThumbnailQueueDeps } from "@/core/render/types"
import { CAPTURE_MAX, DISPLAY_SIZES, NEEDS_LINEAR } from "@/core/render/constants"

/** One render at a time: the caller serialises `regenerate` and `dispose`. */
export class ThumbnailRenderer {
  /** Singleton offscreen renderer: amortizes the context and shader compile and respects the live-context cap. */
  private readonly lease: RendererLease
  private cpuCanvas: OffscreenCanvas | null = null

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
  isOpen(projectId: string | null): boolean {
    return this.deps.projectId() === projectId
  }

  /**
   * The photo's record as it is now in the catalog.
   * @param image - A record of the photo.
   * @returns The current record (the argument when it left the catalog).
   */
  latestOf(image: ImageRecord): ImageRecord {
    return this.deps.record(image.id) ?? image
  }

  /**
   * A PV2 RAW not yet matched to its camera preview (ADR-0032) is fitted first: its thumbnail never shows the bundled
   * profile in place of the camera's look. Until it can be fitted (no linear source yet, or Develop has it open and
   * fits it there), the camera JPEG stays.
   * @param requested - The photo (its latest record is used).
   * @param projectId - The project it was requested in.
   * @returns The photo as it is after the fit and the linear source the fit loaded, or NEEDS_LINEAR.
   */
  private async fitMatch(
    requested: ImageRecord,
    projectId: string
  ): Promise<{ image: ImageRecord; linear: LinearImage | null } | typeof NEEDS_LINEAR> {
    let image = this.latestOf(requested)
    let linear: LinearImage | null = null
    // A RAW that cannot be decoded is never fitted: its preview is all there is.
    if (shouldMatch(image) && !rawDecodeFailed(image.id)) {
      linear = await this.deps.loadLinear(projectId, image)
      if (linear) await this.deps.storeLook(image, linear, projectId)
      image = this.latestOf(requested) // the fit may have just changed it
      if (shouldMatch(image)) return NEEDS_LINEAR
    }
    return { image, linear }
  }

  /**
   * Writes the display sizes of a rendered photo and retires the generation they replace.
   * @param image - The photo.
   * @param sig - The generation signature of this render.
   * @param rendered - The rendered bitmap (closed here).
   * @param projectId - The project it was requested in.
   * @returns True when the files were written and the generation recorded.
   */
  private async storeThumbnails(
    image: ImageRecord,
    sig: string,
    rendered: ImageBitmap,
    projectId: string
  ): Promise<boolean> {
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
  }

  /**
   * Renders the preview with the photo's edits and stores the thumbnails of the result.
   * @param image - The photo.
   * @param sig - The generation signature of this render.
   * @param source - The preview bitmap.
   * @param linear - The linear source already loaded, if any.
   * @param projectId - The project it was requested in.
   * @returns True when new thumbnails were written; NEEDS_LINEAR when a PV2 RAW has no linear source to render from.
   */
  private async renderAndStore(
    image: ImageRecord,
    sig: string,
    source: ImageBitmap,
    linear: LinearImage | null,
    projectId: string
  ): Promise<boolean | typeof NEEDS_LINEAR> {
    const r: Renderer | null = await this.lease.acquire()
    const available = r?.isAvailable ?? false
    const canvas = this.outputCanvas(available)
    if (!r) return false
    // PV2 RAW: render from the same linear source as Develop, so Library matches it (ADR-0024).
    if (isPv2Raw(image) && available) {
      linear ??= await this.deps.loadLinear(projectId, image)
      // Its linear source was dropped by the cache limit (ADR-0033): the 8-bit preview would draw the edits with
      // the display-referred maths, not Develop's. The thumbnail on disk stays until the RAW is decoded again.
      if (!linear && !rawDecodeFailed(image.id)) return NEEDS_LINEAR
    }
    await renderRecordToCanvas(r, canvas, source, image, {
      applyCrop: true,
      maxDim: CAPTURE_MAX,
      linear: available ? linear : null,
      projectId
    })

    // A WebGPU canvas can't be snapshotted with createImageBitmap; ask the
    // renderer (GPU-buffer readback). The CPU fallback drew into a 2D canvas,
    // which reads back normally.
    const rendered = available ? await r.snapshot() : await createImageBitmap(canvas)
    if (!rendered) return false
    return this.storeThumbnails(image, sig, rendered, projectId)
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
  async regenerate(requested: ImageRecord, projectId: string | null): Promise<boolean | typeof NEEDS_LINEAR> {
    if (!projectId || !this.isOpen(projectId)) return false
    const matched = await this.fitMatch(requested, projectId)
    if (matched === NEEDS_LINEAR) return NEEDS_LINEAR
    const { image, linear } = matched

    const sig = renderSignature(image)
    if (sig === SOURCE_SIG) return false // import thumbnail already matches
    if (this.deps.generation(image.id) === sig) return true // the fit changed nothing to render

    // Source is the SAME preview Develop renders from — never decodeRawFull, so a
    // never-opened RAW does not pay a multi-second demosaic just for a thumbnail.
    // A photo with more than 8 bits renders from the display image Develop cached, else from the stored preview.
    let source = await readCachedDisplay(projectId, image).catch(() => null)
    if (!source) {
      const previewBlob = await storage.readAsset(projectId, "previews", previewAssetName(image), "preview")
      if (!previewBlob) return false
      try {
        source = await createImageBitmap(previewBlob)
      } catch {
        return false
      }
    }

    try {
      return await this.renderAndStore(image, sig, source, linear, projectId)
    } finally {
      source.close()
      this.clearMaskTextures(image)
    }
  }

  /** Frees the offscreen renderer. */
  dispose(): void {
    this.lease.dispose()
    this.cpuCanvas = null
  }
}
