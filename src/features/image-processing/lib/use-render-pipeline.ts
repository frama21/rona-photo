/**
 * React hook wiring the Develop viewer canvas to the engine (TDD §5.2/§9.1):
 * rAF-coalesced renders on store changes, retouch pre-compositing, LUT loading,
 * histogram sampling (throttled), CPU fallback when no GPU backend is available.
 *
 * The renderer is created through `createRenderer`, which resolves WebGPU vs
 * WebGL2 from the user's `gpuBackend` preference + capability detection. WebGPU
 * init is async, so creation is a promise; until it resolves the effect renders
 * nothing (no CPU flash), then a version bump kicks the first GPU frame.
 */
import { useEffect, useState, useCallback } from "react"
import type { ImageRecord } from "@engine/domain/image-record"
import { useAppStore, selectIsMaskingPanelOpen } from "@shared/store"
import { RenderController } from "@engine/render/render-controller"
import type { ResolvedBackend } from "@engine/render/renderer"
import type { HistogramData } from "@engine/render/histogram"
import { loadEditBitmap } from "../api/preview-loader"
import { getLutForSettings } from "../api/lut-store"
import { grainSeedFor } from "../api/render-image"

export interface PipelineState {
  /** Attach to the <canvas> that displays the image. */
  canvasRef: (canvas: HTMLCanvasElement | null) => void
  /** Natural (pre-zoom) pixel size of the rendered output. */
  outputSize: { width: number; height: number }
  histogram: HistogramData | null
  loading: boolean
  gpuAvailable: boolean
  /** Backend actually in use for the live preview (null while initialising / CPU). */
  activeBackend: ResolvedBackend | null
}

/** Tells the render effect a new frame is due (renderer ready, mask bitmap uploaded, source loaded). */
function bumpRenderVersion(): void {
  useAppStore.setState(s => ({ editor: { ...s.editor, renderVersion: s.editor.renderVersion + 1 } }))
}

/** Thin React binding: owns state for the UI and forwards everything else to the framework-free RenderController. */
export function useRenderPipeline(image: ImageRecord | null): PipelineState {
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)
  const [outputSize, setOutputSize] = useState({ width: 0, height: 0 })
  const [histogram, setHistogram] = useState<HistogramData | null>(null)
  const [loading, setLoading] = useState(false)
  const [gpuAvailable, setGpuAvailable] = useState(true)
  const [activeBackend, setActiveBackend] = useState<ResolvedBackend | null>(null)

  // useState initialiser (not useMemo): React guarantees the controller is created once per mounted hook.
  const [controller] = useState(
    () =>
      new RenderController({
        loadLut: getLutForSettings,
        loadMaskBitmap: async ref => {
          const { loadMaskBitmap } = await import("@features/masking/api/ai-mask")
          return loadMaskBitmap(ref)
        },
        invalidate: bumpRenderVersion,
        onOutputSize: size =>
          setOutputSize(prev => (prev.width === size.width && prev.height === size.height ? prev : size)),
        onHistogram: setHistogram,
        onBackend: (backend, available) => {
          setGpuAvailable(available)
          setActiveBackend(backend)
        }
      })
  )

  const gpuBackend = useAppStore(s => s.ui.gpuBackend)
  const renderVersion = useAppStore(s => s.editor.renderVersion)
  const beforeAfter = useAppStore(s => s.editor.beforeAfter)
  const activeTool = useAppStore(s => s.editor.activeTool)
  const showMaskOverlay = useAppStore(s => s.editor.showMaskOverlay)
  const activeMaskId = useAppStore(s => s.editor.activeMaskId)
  const suppressMaskOverlay = useAppStore(s => s.editor.suppressMaskOverlay)
  // The red overlay is scoped to the Masking panel being open — on desktop
  // that's the accordion section, on mobile the bottom sheet — same "panel
  // state drives the tool" pattern the Crop grid uses. Shared with the
  // gizmo's own visibility gate in ImageViewer.tsx so both hide together.
  const isMaskingPanelOpen = useAppStore(selectIsMaskingPanelOpen)

  const canvasRef = useCallback((el: HTMLCanvasElement | null) => {
    setCanvas(el)
  }, [])

  // (Re)create the renderer when the canvas mounts or the backend preference changes.
  useEffect(() => {
    if (!canvas) return
    controller.attach(canvas, gpuBackend)
    return () => controller.detach()
  }, [controller, canvas, gpuBackend])

  useEffect(() => () => controller.dispose(), [controller])

  // Load the working bitmap when the image changes.
  useEffect(() => {
    let disposed = false
    controller.setSource(null)
    if (!image) return
    setLoading(true)
    loadEditBitmap(image).then(bitmap => {
      if (disposed) return
      controller.setSource(bitmap)
      setLoading(false)
      bumpRenderVersion()
    })
    return () => {
      disposed = true
    }
  }, [image?.id, controller]) // eslint-disable-line react-hooks/exhaustive-deps

  // Render on every relevant change, coalesced to animation frames by the controller.
  useEffect(() => {
    if (!canvas || !image) return
    // Guided Upright draws over the uncropped frame (like the crop tool), so
    // its normalized guide coordinates map straight to source coordinates.
    const applyCrop = activeTool !== "crop" && activeTool !== "guided-upright"
    controller.requestRender(() => {
      const { editSettings, masks } = useAppStore.getState().editor
      return {
        settings: editSettings,
        masks,
        applyCrop,
        showOriginal: beforeAfter,
        // Overlay follows the selected mask, whatever its kind — AI masks
        // have no tool, so gating on the tool used to hide them entirely.
        // Three gates: the "Show overlay" switch (user preference), the
        // Masking panel being open (auto, like the Crop grid), and not
        // mid-drag on a slider (so the live effect is visible while tuning).
        maskOverlayId: showMaskOverlay && isMaskingPanelOpen && !suppressMaskOverlay ? activeMaskId : null,
        grainSeed: grainSeedFor(image)
      }
    })
    return () => controller.cancelPending()
  }, [
    controller,
    canvas,
    image,
    renderVersion,
    beforeAfter,
    activeTool,
    showMaskOverlay,
    activeMaskId,
    suppressMaskOverlay,
    isMaskingPanelOpen,
    loading
  ])

  return { canvasRef, outputSize, histogram, loading, gpuAvailable, activeBackend }
}
