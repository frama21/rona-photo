/** View geometry of the Develop viewer: container fit, display size, zoom-around-point, wheel, coordinate mapping. */
import { useCallback, useEffect, useRef, useState, type RefObject } from "react"
import { MAX_ZOOM, MIN_ZOOM } from "@/shared/config/constants"
import { useAppStore } from "@/shared/store"
import { clamp } from "@/engine/util"

export interface ViewerGeometry {
  outW: number
  outH: number
  hasOutput: boolean
  displayScale: number
  /** On-screen size of the rendered (cropped) output. */
  dispW: number
  dispH: number
  /** On-screen size of the FULL uncropped frame (overlays that map full-image coordinates). */
  fullDispW: number
  fullDispH: number
  /** Latest scale metrics for native/gesture handlers that must not close over stale render values. */
  viewRef: RefObject<{ displayScale: number; fit: number }>
  dispRef: RefObject<{ dispW: number; dispH: number }>
  /** Pointer client coords → full-image normalized coords (crop-aware). */
  toImage: (clientX: number, clientY: number) => { x: number; y: number }
  /** Full-image normalized coords → display px inside the canvas box. */
  toDisplay: (p: { x: number; y: number }) => { x: number; y: number }
  zoomAround: (newScale: number, clientX: number, clientY: number) => void
  toggleFit100: (clientX: number, clientY: number) => void
}

/**
 * Sizes and positions the photo in the viewer: fit and zoom scale, pan, and the mapping from screen to image coordinates; wheel zooms around the pointer.
 * @param stageRef - The viewer stage.
 * @param wrapperRef - The element that is panned and scaled.
 * @param outputSize - The rendered photo's size.
 * @returns Output and display sizes, scale, and conversion helpers.
 */
export function useViewerGeometry(
  stageRef: RefObject<HTMLDivElement | null>,
  wrapperRef: RefObject<HTMLDivElement | null>,
  outputSize: { width: number; height: number }
): ViewerGeometry {
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 })
  const zoom = useAppStore(s => s.editor.zoom)
  const pan = useAppStore(s => s.editor.pan)
  const activeTool = useAppStore(s => s.editor.activeTool)
  const cropSettings = useAppStore(s => s.editor.editSettings.crop)

  const { width: outW, height: outH } = outputSize
  const hasOutput = outW > 0 && outH > 0
  const fit =
    hasOutput && containerSize.width > 0 && containerSize.height > 0
      ? Math.min(containerSize.width / outW, containerSize.height / outH)
      : 1
  const displayScale = zoom === 0 ? fit : zoom
  const dispW = outW * displayScale
  const dispH = outH * displayScale

  const cropApplied = activeTool !== "crop" && cropSettings.enabled
  const fullDispW = cropApplied && cropSettings.rect.width > 0 ? dispW / cropSettings.rect.width : dispW
  const fullDispH = cropApplied && cropSettings.rect.height > 0 ? dispH / cropSettings.rect.height : dispH

  // Latest view metrics for native/gesture handlers
  const viewRef = useRef({ displayScale, fit })
  viewRef.current = { displayScale, fit }

  // Latest display size for the pulse animation's effect (registered once,
  // fired from an event outside React's render cycle).
  const dispRef = useRef({ dispW, dispH })
  dispRef.current = { dispW, dispH }

  // Publish the visible region (normalized) for the left-panel Navigator.
  useEffect(() => {
    if (!hasOutput || dispW <= 0 || dispH <= 0) return
    const w = Math.min(1, containerSize.width / dispW)
    const h = Math.min(1, containerSize.height / dispH)
    const cx = Math.min(1 - w / 2, Math.max(w / 2, 0.5 - pan.x / dispW))
    const cy = Math.min(1 - h / 2, Math.max(h / 2, 0.5 - pan.y / dispH))
    useAppStore.getState().editor.setViewport({ cx, cy, w, h })
  }, [pan.x, pan.y, dispW, dispH, containerSize.width, containerSize.height, hasOutput])

  // ---- Container size tracking ----------------------------------------
  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const ro = new ResizeObserver(entries => {
      const r = entries[0].contentRect
      setContainerSize({ width: r.width, height: r.height })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [stageRef])

  // ---- Coordinate helpers ----------------------------------------------
  const toImage = useCallback(
    (clientX: number, clientY: number) => {
      const el = wrapperRef.current
      if (!el) return { x: 0, y: 0 }
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) return { x: 0, y: 0 }
      let x = (clientX - r.left) / r.width
      let y = (clientY - r.top) / r.height
      const ed = useAppStore.getState().editor
      const c = ed.editSettings.crop
      if (ed.activeTool !== "crop" && c.enabled) {
        x = c.rect.x + x * c.rect.width
        y = c.rect.y + y * c.rect.height
      }
      return { x, y }
    },
    [wrapperRef]
  )

  const toDisplay = useCallback(
    (p: { x: number; y: number }) => {
      if (cropApplied) {
        return {
          x: ((p.x - cropSettings.rect.x) / cropSettings.rect.width) * dispW,
          y: ((p.y - cropSettings.rect.y) / cropSettings.rect.height) * dispH
        }
      }
      return { x: p.x * dispW, y: p.y * dispH }
    },
    [cropApplied, cropSettings.rect, dispW, dispH]
  )

  // ---- Zoom around a screen point --------------------------------------
  const zoomAround = useCallback(
    (newScale: number, clientX: number, clientY: number) => {
      const stage = stageRef.current
      const wrapper = wrapperRef.current
      if (!stage || !wrapper) return
      const clamped = clamp(newScale, MIN_ZOOM, MAX_ZOOM)
      const wr = wrapper.getBoundingClientRect()
      if (wr.width === 0 || wr.height === 0) return
      const u = (clientX - wr.left) / wr.width
      const v = (clientY - wr.top) / wr.height
      const sr = stage.getBoundingClientRect()
      const cx = clientX - (sr.left + sr.width / 2)
      const cy = clientY - (sr.top + sr.height / 2)
      const { editor } = useAppStore.getState()
      editor.setZoom(clamped)
      editor.setPan({
        x: cx - (u - 0.5) * outW * clamped,
        y: cy - (v - 0.5) * outH * clamped
      })
    },
    [outW, outH, stageRef, wrapperRef]
  )

  const toggleFit100 = useCallback(
    (clientX: number, clientY: number) => {
      const { editor } = useAppStore.getState()
      if (editor.zoom === 0) {
        zoomAround(1, clientX, clientY)
      } else {
        editor.setZoom(0)
        editor.setPan({ x: 0, y: 0 })
      }
    },
    [zoomAround]
  )

  // ---- Wheel: ctrl/pinch = zoom around cursor, plain = pan when zoomed --
  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    /**
     * Zooms around the pointer with the wheel or a trackpad pinch.
     * @param e - The wheel event.
     */
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const { displayScale: ds, fit: f } = viewRef.current
      const { editor } = useAppStore.getState()
      if (e.ctrlKey || e.metaKey) {
        const factor = Math.exp(-e.deltaY * 0.01)
        zoomAround(ds * factor, e.clientX, e.clientY)
      } else if (ds > f * 1.001) {
        editor.setPan({ x: editor.pan.x - e.deltaX, y: editor.pan.y - e.deltaY })
      }
    }
    el.addEventListener("wheel", onWheel, { passive: false })
    return () => el.removeEventListener("wheel", onWheel)
  }, [zoomAround, stageRef])

  return {
    outW,
    outH,
    hasOutput,
    displayScale,
    dispW,
    dispH,
    fullDispW,
    fullDispH,
    viewRef,
    dispRef,
    toImage,
    toDisplay,
    zoomAround,
    toggleFit100
  }
}
