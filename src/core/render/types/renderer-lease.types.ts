import type { GpuPreference, Renderer } from "./renderer.types"

export interface RendererLeaseOptions {
  /** Initial canvas size. */
  width: number
  height: number
  /** Backend preference, read when the renderer is first created. */
  preference: () => GpuPreference
  /** Resize the canvas to the dimensions given to each `acquire` call (export renders at output size). */
  resizeOnAcquire?: boolean
}

export interface RendererLease {
  /** The shared renderer, created on first use; null when OffscreenCanvas or every GPU backend is unavailable. */
  acquire(width?: number, height?: number): Promise<Renderer | null>
  /** The current renderer without creating one. */
  peek(): Renderer | null
  /** The canvas the renderer draws into (null before the first acquire). */
  readonly canvas: OffscreenCanvas | null
  dispose(): void
}
