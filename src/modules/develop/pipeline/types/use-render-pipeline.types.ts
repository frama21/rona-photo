import type { ResolvedBackend } from "@/core/render/types/renderer.types"

export interface PipelineState {
  /** Attach to the <canvas> that displays the image. */
  canvasRef: (canvas: HTMLCanvasElement | null) => void
  /** Natural (pre-zoom) pixel size of the rendered output. */
  outputSize: { width: number; height: number }
  loading: boolean
  gpuAvailable: boolean
  /** Backend actually in use for the live preview (null while initialising / CPU). */
  activeBackend: ResolvedBackend | null
}
