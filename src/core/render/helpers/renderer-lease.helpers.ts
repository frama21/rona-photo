/**
 * One lazily-created, shared offscreen renderer per owner (thumbnails, Develop-panel previews, export batches).
 * Replaces three hand-copied `ensureRenderer` blocks (SRS-ARC-008, SDD §6.4). Amortises the GL/WebGPU context and
 * shader compile and keeps within the browser's live-context cap.
 *
 * Semantics: creation is memoised while it succeeds; a failed creation (null or rejected) makes callers use the CPU
 * path, but is retried by the next acquire after RENDERER_RETRY_MS instead of being cached for the whole session
 * (ADR-0048). The backend preference is read once, at creation time.
 */

import { createRenderer } from "../services/renderer.service"
import { RENDERER_RETRY_MS } from "../constants/renderer-lease.constants"
import type { Renderer } from "@/core/render/types/renderer.types"
import type { RendererLeaseOptions, RendererLease } from "@/core/render/types/renderer-lease.types"

/**
 * Creates a lease on one shared offscreen renderer.
 * @param opts - Initial size, backend preference and resize behaviour.
 * @returns The lease.
 */
export function createRendererLease(opts: RendererLeaseOptions): RendererLease {
  let renderer: Renderer | null = null
  let pending: Promise<Renderer | null> | null = null
  let canvas: OffscreenCanvas | null = null
  let failedAt = 0

  /** Forgets the failed creation so the next acquire (after the backoff) tries again. */
  const fail = () => {
    failedAt = Date.now()
    pending = null
  }

  return {
    async acquire(width, height) {
      if (typeof OffscreenCanvas === "undefined") return null
      if (!canvas) canvas = new OffscreenCanvas(width ?? opts.width, height ?? opts.height)
      else if (opts.resizeOnAcquire && width !== undefined && height !== undefined) {
        canvas.width = width
        canvas.height = height
      }
      if (renderer) return renderer
      if (failedAt && Date.now() - failedAt < RENDERER_RETRY_MS) return null
      pending ??= createRenderer(canvas, opts.preference()).then(
        r => {
          if (r) renderer = r
          else fail()
          return r
        },
        () => {
          fail()
          return null
        }
      )
      return pending
    },
    peek: () => renderer,
    get canvas() {
      return canvas
    },
    dispose() {
      renderer?.dispose()
      renderer = null
      pending = null
      canvas = null
      failedAt = 0
    }
  }
}
