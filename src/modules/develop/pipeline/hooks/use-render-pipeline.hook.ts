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
import type { ImageRecord } from "@/shared/entities/image-record"
import { useAppStore } from "@/app/stores"
import { RenderController } from "@/core/render/services/render-controller.service"
import type { ResolvedBackend } from "@/core/render/types/renderer.types"
import { loadMaskBitmap, loadEditSource, getLutForSettings } from "@/shared/services/catalog"
import { setHistogram } from "../services/histogram-signal.service"
import { useDevelopUiStore } from "../../stores/develop-ui.store"
import { useEditorStore } from "../../stores/editor.store"
import type { PipelineState } from "@/modules/develop/pipeline/types/use-render-pipeline.types"
import {
  bumpRenderVersion,
  renderInputs,
  frameFor
} from "@/modules/develop/pipeline/helpers/use-render-pipeline.helper"

/**
 * Thin React binding: owns state for the UI and forwards everything else to the framework-free RenderController.
 * @param image - The photo being edited, or null.
 * @returns The canvas ref, output size, loading state and active GPU backend.
 */
export function useRenderPipeline(image: ImageRecord | null): PipelineState {
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)
  const [outputSize, setOutputSize] = useState({ width: 0, height: 0 })
  const [loading, setLoading] = useState(false)
  const [gpuAvailable, setGpuAvailable] = useState(true)
  const [activeBackend, setActiveBackend] = useState<ResolvedBackend | null>(null)

  // useState initialiser (not useMemo): React guarantees the controller is created once per mounted hook.
  const [controller] = useState(
    () =>
      new RenderController({
        loadLut: getLutForSettings,
        loadMaskBitmap,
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

  // Load the working photo (a PV2 RAW's linear image + display bitmap) when the image changes.
  useEffect(() => {
    let disposed = false
    controller.setSource(null)
    setHistogram(null)
    if (!image) return
    setLoading(true)
    loadEditSource(image).then(source => {
      if (disposed) return
      controller.setSource(source?.bitmap ?? null, source?.linear ?? null)
      setLoading(false)
      bumpRenderVersion()
    })
    return () => {
      disposed = true
    }
  }, [image?.id, controller]) // eslint-disable-line react-hooks/exhaustive-deps

  // Render on every relevant store change, coalesced to animation frames by the controller. The subscription lives
  // outside React (SRS-NFR-003/008): a slider tick bumps `renderVersion` and schedules a frame without re-rendering
  // the viewer tree.
  useEffect(() => {
    if (!canvas || !image) return
    /**
     * Asks the controller for a frame of the current state.
     * @returns Nothing.
     */
    const request = () => controller.requestRender(() => frameFor(useAppStore.getState(), image))
    request()
    const unsubscribe = useEditorStore.subscribe((state, prev) => {
      const before = renderInputs(prev)
      if (renderInputs(state).some((v, i) => v !== before[i])) request()
    })
    // The open panel gates the mask overlay (and the crop grid): it lives in the global preferences.
    const unsubscribePanels = useAppStore.subscribe((state, prev) => {
      if (state.ui.openPanels[0] !== prev.ui.openPanels[0]) request()
    })
    // The mobile Masks sheet lives in Develop's own store: opening or closing it shows or hides the red overlay too.
    const unsubscribeSheet = useDevelopUiStore.subscribe((state, prev) => {
      if ((state.mobileBottomSheet === "masks") !== (prev.mobileBottomSheet === "masks")) request()
    })
    return () => {
      unsubscribe()
      unsubscribePanels()
      unsubscribeSheet()
      controller.cancelPending()
    }
  }, [controller, canvas, image, loading])

  return { canvasRef, outputSize, loading, gpuAvailable, activeBackend }
}
