/**
 * Interactive Develop image viewer (UID §7.2): zoom/pan/fit, gestures,
 * crop / mask / retouch overlays, before-after badge, GPU fallback notice.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { FileWarning, Flag as FlagPickIcon, FlagOff, Loader2, X } from "lucide-react"
import { useAppStore, selectIsMaskingPanelOpen } from "@shared/store"
import type { ToolType } from "@shared/store"
import type { ColorLabel, ImageRecord } from "@engine/domain/image-record"
import { visibleImages } from "@features/catalog"
import type { PipelineState } from "@features/image-processing"
import { LABEL_DOT_CLASSES, RatingStars } from "@features/rating-labeling"
import { MAX_ZOOM, MIN_ZOOM } from "@shared/config/constants"
import { useImageGestures } from "@shared/lib/gestures"
import { clamp } from "@engine/util"
import { cn } from "@shared/lib/cn"
import { Badge, Button, IconTooltip } from "@shared/ui"
import { onTransformPulse } from "../lib/transform-pulse"
import { CropOverlay, CropToolbar } from "./CropOverlay"
import { GuideUprightOverlay, GuideUprightToolbar } from "./GuideUprightOverlay"
import { MaskGizmos } from "./MaskGizmos"
import { RetouchOverlay } from "./RetouchOverlay"
import { ZoomControls } from "./ZoomControls"

/** Tools that place a retouch spot — they share the overlay and the crosshair. */
function isRetouchTool(tool: ToolType): boolean {
  return tool === "heal" || tool === "clone" || tool === "redeye"
}

export interface ImageViewerProps {
  image: ImageRecord
  pipeline: PipelineState
}

/** Opens the previous/next image in the current filtered+sorted order. */
function navigateBy(delta: number): void {
  const st = useAppStore.getState()
  const list = visibleImages(
    st.catalog.images,
    st.catalog.filter,
    st.catalog.sort,
    st.catalog.collections,
    st.catalog.smartCollections
  )
  const idx = list.findIndex(i => i.id === st.editor.editingImageId)
  if (idx < 0) return
  const next = list[idx + delta]
  if (next) st.editor.openInEditor(next.id)
}

function UnsupportedCard({ image }: { image: ImageRecord }) {
  const ext = image.fileName.split(".").pop()?.toUpperCase() ?? "FILE"
  return (
    <div className="flex max-w-sm flex-col items-center gap-3 rounded-lg border border-panel-border bg-panel p-8 text-center">
      <FileWarning className="h-10 w-10 text-status-warning" aria-hidden="true" />
      <Badge variant="secondary" className="font-mono">
        {ext}
      </Badge>
      <p className="text-sm font-medium">{image.fileName}</p>
      <p className="text-xs text-muted-foreground">
        {image.decodeError ??
          (image.isRaw
            ? "This RAW file could not be decoded (unsupported compression?)"
            : "Format not supported by this browser")}
      </p>
    </div>
  )
}

const QUICK_LABELS: Exclude<ColorLabel, "none">[] = ["red", "yellow", "green", "blue", "purple"]

/**
 * Floating quick-rating panel opened by a touch long-press on the photo
 * (UID §8.4): stars, color labels and pick/reject flags for the image.
 */
function QuickRatingMenu({
  image,
  point,
  onClose
}: {
  image: ImageRecord
  point: { x: number; y: number }
  onClose: () => void
}) {
  const panelRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState(point)

  // Keep the panel fully on-screen (it renders above the press point).
  useLayoutEffect(() => {
    const el = panelRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    setPos({
      x: clamp(point.x, 8 + r.width / 2, Math.max(8 + r.width / 2, window.innerWidth - 8 - r.width / 2)),
      y: clamp(point.y, r.height + 20, window.innerHeight - 8)
    })
  }, [point])

  // Dismiss on outside tap or Escape.
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const panel = panelRef.current
      if (panel && e.target instanceof Node && !panel.contains(e.target)) onClose()
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("pointerdown", onPointerDown, true)
    window.addEventListener("keydown", onKeyDown)
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true)
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [onClose])

  const catalog = () => useAppStore.getState().catalog

  return (
    <div
      ref={panelRef}
      role="group"
      aria-label="Quick rating"
      className="fixed z-600 flex flex-col items-stretch gap-1 rounded-lg border border-panel-border bg-toolbar p-2 shadow-lg"
      style={{ left: pos.x, top: pos.y, transform: "translate(-50%, calc(-100% - 12px))" }}
    >
      <div className="flex justify-center">
        <RatingStars rating={image.rating} onChange={r => catalog().setRating([image.id], r)} />
      </div>

      <div className="flex items-center justify-center" role="group" aria-label="Color label">
        {QUICK_LABELS.map(label => {
          const active = image.colorLabel === label
          return (
            <button
              key={label}
              type="button"
              aria-label={`${label} label`}
              aria-pressed={active}
              className="flex h-11 w-11 items-center justify-center rounded-md transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              onClick={() => catalog().setColorLabel([image.id], active ? "none" : label)}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "h-4 w-4 rounded-full",
                  LABEL_DOT_CLASSES[label],
                  active && "ring-2 ring-ring ring-offset-2 ring-offset-toolbar"
                )}
              />
            </button>
          )
        })}
      </div>

      <div className="flex items-stretch gap-1">
        <Button
          type="button"
          variant={image.flag === "pick" ? "secondary" : "ghost"}
          size="sm"
          aria-pressed={image.flag === "pick"}
          className="h-11 flex-1 gap-1.5"
          onClick={() => catalog().setFlag([image.id], image.flag === "pick" ? "none" : "pick")}
        >
          <FlagPickIcon
            aria-hidden="true"
            className={cn("h-4 w-4", image.flag === "pick" && "fill-current text-status-info")}
          />
          Pick
        </Button>
        <Button
          type="button"
          variant={image.flag === "reject" ? "secondary" : "ghost"}
          size="sm"
          aria-pressed={image.flag === "reject"}
          className="h-11 flex-1 gap-1.5"
          onClick={() => catalog().setFlag([image.id], image.flag === "reject" ? "none" : "reject")}
        >
          <FlagOff aria-hidden="true" className={cn("h-4 w-4", image.flag === "reject" && "text-status-error")} />
          Reject
        </Button>
      </div>
    </div>
  )
}

export function ImageViewer({ image, pipeline }: ImageViewerProps) {
  const stageRef = useRef<HTMLDivElement>(null)
  const wrapperRef = useRef<HTMLDivElement>(null)
  /** Just the canvas's own transform layer — spins/mirrors for the Rotate/Flip
   *  animation cue without touching the crop grid, which is a sibling. */
  const canvasPulseRef = useRef<HTMLDivElement>(null)
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 })
  const [gpuNoticeDismissed, setGpuNoticeDismissed] = useState(false)
  const [spaceDown, setSpaceDown] = useState(false)
  const spaceRef = useRef(false)

  // Quick-rating menu opened by a touch long-press (UID §8.4).
  const [quickMenu, setQuickMenu] = useState<{ x: number; y: number } | null>(null)

  // View-only "peek" rotation from a two-finger twist (UID §8.4); never an edit.
  const [viewRotation, setViewRotation] = useState(0)
  const [rotateEaseBack, setRotateEaseBack] = useState(false)
  const viewRotationRef = useRef(0)
  const easeTimerRef = useRef(0)

  const zoom = useAppStore(s => s.editor.zoom)
  const pan = useAppStore(s => s.editor.pan)
  const activeTool = useAppStore(s => s.editor.activeTool)
  const beforeAfter = useAppStore(s => s.editor.beforeAfter)
  const cropSettings = useAppStore(s => s.editor.editSettings.crop)
  const activeMaskId = useAppStore(s => s.editor.activeMaskId)
  const isMaskingPanelOpen = useAppStore(selectIsMaskingPanelOpen)

  const { width: outW, height: outH } = pipeline.outputSize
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
  }, [])

  // ---- Coordinate helpers ----------------------------------------------
  /** Pointer client coords → full-image normalized coords (crop-aware). */
  const toImage = useCallback((clientX: number, clientY: number) => {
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
  }, [])

  /** Full-image normalized coords → display px inside the canvas box. */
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
    [outW, outH]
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
  }, [zoomAround])

  // ---- Keyboard: Space pans, Escape exits the active tool ---------------
  useEffect(() => {
    const isEditable = (t: EventTarget | null) =>
      t instanceof HTMLElement && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditable(e.target)) return
      if (e.code === "Space") {
        e.preventDefault()
        if (!spaceRef.current) {
          spaceRef.current = true
          setSpaceDown(true)
        }
      } else if (e.key === "Escape") {
        // The crop overlay owns Escape (it reverts to its entry snapshot first).
        if (useAppStore.getState().editor.activeTool === "crop") return
        useAppStore.getState().editor.setActiveTool("none")
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        spaceRef.current = false
        setSpaceDown(false)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    window.addEventListener("keyup", onKeyUp)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      window.removeEventListener("keyup", onKeyUp)
    }
  }, [])

  // ---- View rotation ease-back -------------------------------------------
  // The twist is a peek gesture: on pointer release the wrapper eases back to
  // 0 over 200ms, then the transition is removed so pan/zoom stay immediate.
  useEffect(() => {
    const settle = () => {
      if (viewRotationRef.current === 0) return
      viewRotationRef.current = 0
      setRotateEaseBack(true)
      setViewRotation(0)
      window.clearTimeout(easeTimerRef.current)
      easeTimerRef.current = window.setTimeout(() => setRotateEaseBack(false), 220)
    }
    window.addEventListener("pointerup", settle)
    window.addEventListener("pointercancel", settle)
    return () => {
      window.removeEventListener("pointerup", settle)
      window.removeEventListener("pointercancel", settle)
      window.clearTimeout(easeTimerRef.current)
    }
  }, [])

  // ---- Rotate/Flip animation cue ------------------------------------------
  // geometry.rotate90/flipH/flipV commit instantly, so this plays a matching
  // spin/mirror on the canvas's own layer (not the crop grid, a sibling) to
  // cover what would otherwise be a jump cut. A rotate briefly scales down so
  // the swept bounding box never exceeds the stage's clipped bounds.
  useEffect(
    () =>
      onTransformPulse(kind => {
        const el = canvasPulseRef.current
        if (!el) return
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
        const { dispW: w, dispH: h } = dispRef.current
        const shrink = w > 0 && h > 0 ? Math.min(w, h) / Math.max(w, h) : 1
        const keyframes: Keyframe[] =
          kind === "rotateRight"
            ? [{ transform: `rotate(-90deg) scale(${shrink})` }, { transform: "rotate(0deg) scale(1)" }]
            : kind === "rotateLeft"
              ? [{ transform: `rotate(90deg) scale(${shrink})` }, { transform: "rotate(0deg) scale(1)" }]
              : kind === "flipH"
                ? [{ transform: "scaleX(-1)" }, { transform: "scaleX(1)" }]
                : [{ transform: "scaleY(-1)" }, { transform: "scaleY(1)" }]
        el.getAnimations().forEach(a => a.cancel())
        el.animate(keyframes, { duration: 260, easing: "cubic-bezier(0.22, 1, 0.36, 1)" })
      }),
    []
  )

  // Close the quick menu when navigating to another image.
  useEffect(() => setQuickMenu(null), [image.id])

  // ---- Gestures ----------------------------------------------------------
  useImageGestures(
    stageRef,
    {
      onDoubleTap: e => {
        const { activeTool: tool } = useAppStore.getState().editor
        if (tool === "none") toggleFit100(e.clientX, e.clientY)
      },
      onLongPress: e => {
        const { activeTool: tool } = useAppStore.getState().editor
        if (tool !== "none" || e.pointerType !== "touch") return
        setQuickMenu({ x: e.clientX, y: e.clientY })
      },
      onPinch: (scale, center) => {
        zoomAround(viewRef.current.displayScale * scale, center.x, center.y)
      },
      onRotate: angleDeg => {
        if (useAppStore.getState().editor.activeTool !== "none") return
        setRotateEaseBack(false)
        viewRotationRef.current += angleDeg
        setViewRotation(viewRotationRef.current)
      },
      onPan: (dx, dy) => {
        const { editor } = useAppStore.getState()
        const { displayScale: ds, fit: f } = viewRef.current
        const panAllowed = spaceRef.current || (editor.activeTool === "none" && ds > f * 1.001)
        if (panAllowed) {
          editor.setPan({ x: editor.pan.x + dx, y: editor.pan.y + dy })
        }
      },
      onSwipe: dir => {
        const { editor } = useAppStore.getState()
        if (editor.zoom !== 0 || editor.activeTool !== "none") return
        if (dir === "left") navigateBy(1)
        else if (dir === "right") navigateBy(-1)
      }
    },
    !image.unsupported
  )

  // ---- Cursor ------------------------------------------------------------
  // Default (no tool) is always the navigation grab cursor so panning/moving is
  // the primary gesture; tools that repurpose the cursor (heal/clone crosshair)
  // are toggles — press the tool again or Escape to return here.
  const cursorClass = spaceDown
    ? "cursor-grab"
    : isRetouchTool(activeTool)
      ? "cursor-crosshair"
      : activeTool === "none"
        ? "cursor-grab"
        : ""

  const showMaskGizmos =
    isMaskingPanelOpen &&
    (activeTool === "brush" || activeTool === "linear" || activeTool === "radial" || activeMaskId !== null)

  return (
    <div
      ref={stageRef}
      role="application"
      aria-label="Image viewer"
      className={cn(
        "relative flex min-h-0 flex-1 touch-none select-none items-center justify-center overflow-hidden bg-canvas",
        cursorClass
      )}
    >
      {/* GPU fallback notice */}
      {!pipeline.gpuAvailable && !gpuNoticeDismissed && (
        <div className="absolute inset-x-0 top-0 z-40 flex items-center justify-center gap-2 border-b border-panel-border bg-panel/95 px-3 py-1.5">
          <span className="text-xs text-status-warning">GPU unavailable — reduced-quality CPU preview</span>
          <Button
            variant="ghost"
            size="icon"
            className="h-11 w-11 md:h-5 md:w-5"
            aria-label="Dismiss GPU notice"
            onClick={() => setGpuNoticeDismissed(true)}
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </Button>
        </div>
      )}

      {/* Before badge */}
      {beforeAfter && !image.unsupported && (
        <Badge variant="secondary" className="absolute left-3 top-3 z-30 font-mono text-[10px] tracking-widest">
          BEFORE
        </Badge>
      )}

      {image.unsupported ? (
        <UnsupportedCard image={image} />
      ) : (
        <>
          <div
            ref={wrapperRef}
            className="relative shrink-0"
            style={{
              width: dispW,
              height: dispH,
              transform: `translate(${pan.x}px, ${pan.y}px) rotate(${viewRotation}deg)`,
              transition: rotateEaseBack ? "transform 200ms cubic-bezier(0.4, 0, 0.2, 1)" : undefined,
              visibility: hasOutput ? "visible" : "hidden"
            }}
          >
            {/* While cropping the pipeline renders the image unrotated; preview the
                straighten angle by spinning the canvas under the fixed crop rect. */}
            <div ref={canvasPulseRef} className="h-full w-full">
              <canvas
                ref={pipeline.canvasRef}
                className="block h-full w-full max-w-none"
                style={
                  activeTool === "crop" && cropSettings.angle !== 0
                    ? { transform: `rotate(${cropSettings.angle}deg)` }
                    : undefined
                }
              />
            </div>
            {activeTool === "crop" && hasOutput && (
              <CropOverlay dispW={dispW} dispH={dispH} imageAspect={outW / outH} />
            )}
            {showMaskGizmos && activeTool !== "crop" && hasOutput && (
              <MaskGizmos
                dispW={dispW}
                dispH={dispH}
                fullDispW={fullDispW}
                fullDispH={fullDispH}
                toImage={toImage}
                toDisplay={toDisplay}
              />
            )}
            {isRetouchTool(activeTool) && hasOutput && (
              <RetouchOverlay
                dispW={dispW}
                dispH={dispH}
                fullDispW={fullDispW}
                toImage={toImage}
                toDisplay={toDisplay}
              />
            )}
            {activeTool === "guided-upright" && hasOutput && <GuideUprightOverlay dispW={dispW} dispH={dispH} />}
          </div>

          {/* Space+drag pan layer sits above all overlays */}
          {spaceDown && <div className="absolute inset-0 z-30 cursor-grab" aria-hidden="true" />}

          {pipeline.loading && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-canvas/60">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" aria-hidden="true" />
              <span className="sr-only">Loading image…</span>
            </div>
          )}

          {activeTool === "crop" && hasOutput && <CropToolbar imageAspect={outW / outH} />}
          {activeTool === "guided-upright" && hasOutput && <GuideUprightToolbar />}

          {/* Before / After toggle (was in the removed tool rail; shortcut: \ ). */}
          {hasOutput && (
            <IconTooltip label="Before / After (\)" side="top">
              <Button
                variant={beforeAfter ? "default" : "ghost"}
                size="icon"
                aria-label="Before / After"
                aria-pressed={beforeAfter}
                className="absolute bottom-3 left-3 z-20 h-8 w-8 rounded-md border border-panel-border bg-toolbar/90 backdrop-blur"
                onClick={() => useAppStore.getState().editor.setBeforeAfter(!beforeAfter)}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                  className="h-4 w-4"
                >
                  <rect x="3" y="4" width="18" height="16" rx="2" />
                  <line x1="12" y1="4" x2="12" y2="20" />
                </svg>
              </Button>
            </IconTooltip>
          )}

          <ZoomControls displayScale={displayScale} isFit={zoom === 0} />

          {quickMenu && activeTool === "none" && (
            <QuickRatingMenu image={image} point={quickMenu} onClose={() => setQuickMenu(null)} />
          )}
        </>
      )}
    </div>
  )
}
