import type { ResolvedBackend } from "@/core/render/types/renderer.types"

export interface PipelineState {
  /** Attach to the <canvas> that displays the image. */
  canvasRef: (canvas: HTMLCanvasElement | null) => void
  /** Natural (pre-zoom) pixel size of the rendered output. */
  outputSize: { width: number; height: number }
  /** Nothing can be shown yet: the photo is still being read or decoded. */
  loading: boolean
  /** The photo could not be opened (decode failed); `retry` tries again. */
  failed: boolean
  retry: () => void
  /** The photo is editable, but its 8-bit rendering (CPU fallback, 8-bit tools) is still being built. */
  refining: boolean
  gpuAvailable: boolean
  /** Backend actually in use for the live preview (null while initialising / CPU). */
  activeBackend: ResolvedBackend | null
}
