/**
 * One lazily-created, shared offscreen renderer per owner (thumbnails, Develop-panel previews, export batches).
 * Replaces three hand-copied `ensureRenderer` blocks (SRS-ARC-008, SDD §6.4). Amortises the GL/WebGPU context and
 * shader compile and keeps within the browser's live-context cap.
 *
 * Semantics kept from v1.3.0: creation is memoised (a failed creation is cached as `null`, callers then use the CPU
 * path), the backend preference is read once, at creation time.
 */
import { createRenderer, type GpuPreference, type Renderer } from "../services/renderer.service"

interface RendererLeaseOptions {
  /** Initial canvas size. */
  width: number
  height: number
  /** Backend preference, read when the renderer is first created. */
  preference: () => GpuPreference
  /** Resize the canvas to the dimensions given to each `acquire` call (export renders at output size). */
  resizeOnAcquire?: boolean
}

interface RendererLease {
  /** The shared renderer, created on first use; null when OffscreenCanvas or every GPU backend is unavailable. */
  acquire(width?: number, height?: number): Promise<Renderer | null>
  /** The current renderer without creating one. */
  peek(): Renderer | null
  /** The canvas the renderer draws into (null before the first acquire). */
  readonly canvas: OffscreenCanvas | null
  dispose(): void
}

/**
 * Creates a lease on one shared offscreen renderer.
 * @param opts - Initial size, backend preference and resize behaviour.
 * @returns The lease.
 */
export function createRendererLease(opts: RendererLeaseOptions): RendererLease {
  let renderer: Renderer | null = null
  let pending: Promise<Renderer | null> | null = null
  let canvas: OffscreenCanvas | null = null

  return {
    async acquire(width, height) {
      if (typeof OffscreenCanvas === "undefined") return null
      if (!canvas) canvas = new OffscreenCanvas(width ?? opts.width, height ?? opts.height)
      else if (opts.resizeOnAcquire && width !== undefined && height !== undefined) {
        canvas.width = width
        canvas.height = height
      }
      if (renderer) return renderer
      pending ??= createRenderer(canvas, opts.preference()).then(r => (renderer = r))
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
    }
  }
}
