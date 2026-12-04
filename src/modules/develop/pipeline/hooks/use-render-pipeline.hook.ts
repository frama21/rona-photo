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

import { useEffect, useState, useCallback, useRef, useMemo } from "react"
import type { ImageRecord } from "@/shared/entities/image-record"
import { useAppStore } from "@/app/stores"
import { RenderController } from "@/core/render/services/render-controller.service"
import type { ResolvedBackend } from "@/core/render/types/renderer.types"
import { loadMaskBitmap, openEditSource, getLutForSettings } from "@/shared/services/catalog"
import { setHistogram } from "../services/histogram-signal.service"
import { useDevelopUiStore } from "../../stores/develop-ui.store"
import { useEditorStore } from "../../stores/editor.store"
import { REFINE_INDICATOR_DELAY_MS } from "@/modules/develop/pipeline/constants/use-render-pipeline.constant"
import type { PipelineState } from "@/modules/develop/pipeline/types/use-render-pipeline.types"
import {
  bumpRenderVersion,
  renderInputs,
  frameFor
} from "@/modules/develop/pipeline/helpers/use-render-pipeline.helper"
import { sizeForImage } from "../helpers/output-size.helper"
import { matchFor } from "@/modules/develop/pipeline/helpers/use-render-pipeline.helper"

/**
 * Thin React binding: owns state for the UI and forwards everything else to the framework-free RenderController.
 * @param image - The photo being edited, or null.
 * @returns The canvas ref, output size, loading state and active GPU backend.
 */
export function useRenderPipeline(image: ImageRecord | null): PipelineState {
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)
  // The size the renderer last reported, and for which photo. A size that belongs to the previous photo is ignored:
  // the first frame of the next one resizes the canvas buffer before React commits the new size, and with the old
  // size still on the wrapper that frame was stretched until the commit.
  const [reported, setReported] = useState<{ width: number; height: number; id: string | null }>({
    width: 0,
    height: 0,
    id: null
  })
  const imageIdRef = useRef<string | null>(null)
  imageIdRef.current = image?.id ?? null
  const outputSize = useMemo(() => sizeForImage(reported, image?.id ?? null), [reported, image?.id])
  const [loading, setLoading] = useState(false)
  /** The photo could not be decoded (not merely cancelled by moving on); `retry` opens it again. */
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const retry = useCallback(() => setAttempt(n => n + 1), [])
  /** A photo opened from its linear image alone is still building its 8-bit rendering (CPU fallback, 8-bit tools). */
  const [refining, setRefining] = useState(false)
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
          setReported(prev =>
            prev.width === size.width && prev.height === size.height && prev.id === imageIdRef.current
              ? prev
              : { ...size, id: imageIdRef.current }
          ),
        onHistogram: setHistogram,
        onBackend: (backend, available) => {
          setGpuAvailable(available)
          setActiveBackend(backend)
        }
      })
  )

  const gpuBackend = useAppStore(s => s.ui.gpuBackend)
  const gpuAvailableRef = useRef(true)
  gpuAvailableRef.current = gpuAvailable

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

  // Load the working photo when the image changes. A PV2 RAW whose linear image is cached opens from that alone: the
  // GPU can render it at once, so the spinner goes and the sliders work while the 8-bit rendering (CPU fallback and
  // 8-bit tools only) is still being built. Nothing about the pixels differs — the same numbers, the same source —
  // so the result and the export are identical. Moving on to another photo aborts a decode still waiting its turn.
  useEffect(() => {
    let disposed = false
    const abort = new AbortController()
    let refineTimer: ReturnType<typeof setTimeout> | undefined
    controller.setSource(null)
    useDevelopUiStore.getState().setRawPreview("none")
    setHistogram(null)
    setRefining(false)
    setFailed(false)
    if (!image) return
    setLoading(true)
    void openEditSource(image, abort.signal).then(opened => {
      if (disposed) return
      if (!opened) setFailed(true)
      controller.setSource(opened?.bitmap ?? null, opened?.linear ?? null)
      bumpRenderVersion()
      if (opened?.preview) {
        // A cold RAW (ADR-0050): its camera preview is on screen, view-only. The half-size decode makes it editable
        // (same PV2 maths as the final source, so nothing jumps), the full decode swaps in. Settings, masks, history
        // and the view are not touched; only the pixels underneath change.
        setLoading(false)
        useDevelopUiStore.getState().setRawPreview("jpeg")
        const previewBitmap = opened.bitmap
        let fitted = false // the colour match was fitted on the half-size source: the final one keeps it
        let finished = false
        void opened.interim?.then(async linear => {
          if (disposed || finished || !linear) return
          // The match is fitted before editing starts, so the final decode brings no colour change.
          const look = await matchFor(image, linear, previewBitmap)
          if (disposed || finished) return
          fitted = true
          if (look !== undefined) useEditorStore.getState().applyPhotoMatch(image.id, look)
          controller.setSource(previewBitmap, linear)
          useDevelopUiStore.getState().setRawPreview("interim")
          bumpRenderVersion()
        })
        void opened.complete.then(async source => {
          if (disposed) return
          if (!source) {
            setFailed(true)
            return
          }
          if (source.linear && !fitted) {
            const look = await matchFor(image, source.linear, previewBitmap)
            if (disposed) return
            if (look !== undefined) useEditorStore.getState().applyPhotoMatch(image.id, look)
          }
          finished = true
          controller.setSource(source.bitmap, source.linear ?? null)
          useDevelopUiStore.getState().setRawPreview("none")
          bumpRenderVersion()
          previewBitmap?.close()
        })
        return
      }
      // A RAW opened from its cached linear image has no preview stage: its match, if it has none yet, follows.
      if (opened?.linear)
        void matchFor(image, opened.linear).then(look => {
          if (!disposed && look !== undefined) useEditorStore.getState().applyPhotoMatch(image.id, look)
        })
      // Without a GPU the CPU fallback needs the bitmap, so the wait goes on until it is there.
      if (!opened || opened.bitmap || gpuAvailableRef.current) setLoading(false)
      if (!opened || opened.bitmap) return
      refineTimer = setTimeout(() => setRefining(true), REFINE_INDICATOR_DELAY_MS)
      void opened.complete.then(source => {
        if (disposed) return
        clearTimeout(refineTimer)
        if (source) controller.setBitmap(source.bitmap)
        setRefining(false)
        setLoading(false)
        bumpRenderVersion()
      })
    })
    return () => {
      disposed = true
      abort.abort()
      clearTimeout(refineTimer)
      useDevelopUiStore.getState().setRawPreview("none")
    }
  }, [image?.id, controller, attempt]) // oxlint-disable-line react-hooks/exhaustive-deps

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

  return { canvasRef, outputSize, loading, failed, retry, refining, gpuAvailable, activeBackend }
}
