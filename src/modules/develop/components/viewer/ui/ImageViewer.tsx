/**
 * Interactive Develop image viewer (UID §7.2): zoom/pan/fit, gestures,
 * crop / mask / retouch overlays, before-after badge, GPU fallback notice.
 * Composition only: geometry lives in `use-viewer-geometry`, input in `use-viewer-input`.
 */

import { useRef, useState, useId } from "react"
import { countModifiedPanels } from "@/shared/entities/edit-settings"
import { X } from "lucide-react"
import { cn } from "@/shared/helpers/cn.helper"
import { Badge, Button, IconTooltip } from "@/shared/components/ui"
import { useViewerGeometry } from "../hooks/use-viewer-geometry.hook"
import { useViewerInput } from "../hooks/use-viewer-input.hook"
import { useZoomTiles } from "../hooks/use-zoom-tiles.hook"
import { ZoomTilesOverlay } from "./ZoomTilesOverlay"
import { CropOverlay } from "./CropOverlay"
import { CropToolbar } from "./CropToolbar"
import { GuideUprightOverlay, GuideUprightToolbar } from "./GuideUprightOverlay"
import { MaskGizmos } from "./MaskGizmos"
import { QuickRatingMenu } from "./QuickRatingMenu"
import { RetouchOverlay } from "./RetouchOverlay"
import { UnsupportedCard } from "./UnsupportedCard"
import { ZoomControls } from "./ZoomControls"
import { PhotoControls } from "./PhotoControls"
import { OpenPlaceholder } from "./OpenPlaceholder"
import { OpenStatus } from "./OpenStatus"
import { OpenFailed } from "./OpenFailed"
import { describePhoto } from "@/shared/components/rating"
import { useT } from "@/shared/i18n"
import { useMaskingPanelOpen } from "../../../hooks/use-masking-panel-open.hook"
import { useEditorStore } from "../../../stores/editor.store"
import { useDevelopUiStore } from "../../../stores/develop-ui.store"
import { isRetouchTool } from "@/modules/develop/components/viewer/helpers/image-viewer.helper"
import type { ImageViewerProps } from "@/modules/develop/components/viewer/types/image-viewer.types"

export function ImageViewer({ image, pipeline }: Readonly<ImageViewerProps>) {
  const t = useT()

  const descriptionId = useId()
  const stageRef = useRef<HTMLDivElement>(null)
  const wrapperRef = useRef<HTMLDivElement>(null)
  /**
   * Just the canvas's own transform layer — spins/mirrors for the Rotate/Flip
   * animation cue without touching the crop grid, which is a sibling.
   */
  const canvasPulseRef = useRef<HTMLDivElement>(null)
  const [gpuNoticeDismissed, setGpuNoticeDismissed] = useState(false)

  const zoom = useEditorStore(s => s.zoom)
  const pan = useEditorStore(s => s.pan)
  const activeTool = useEditorStore(s => s.activeTool)
  const beforeAfter = useEditorStore(s => s.beforeAfter)
  const cropSettings = useEditorStore(s => s.editSettings.crop)
  const activeMaskId = useEditorStore(s => s.activeMaskId)
  const rawPreview = useDevelopUiStore(s => s.rawPreview)
  const isMaskingPanelOpen = useMaskingPanelOpen()

  const geometry = useViewerGeometry(stageRef, wrapperRef, pipeline.outputSize)
  const { outW, outH, hasOutput, displayScale, dispW, dispH, fullDispW, fullDispH, toImage, toDisplay } = geometry
  const showMaskOverlay = useEditorStore(s => s.showMaskOverlay)
  // The tiles show the edited photo only: hide them where the normal canvas shows something else.
  const zoomTiles = useZoomTiles({
    image,
    pipeline,
    geometry,
    suppressed:
      beforeAfter ||
      activeTool === "crop" ||
      activeTool === "guided-upright" ||
      (showMaskOverlay && isMaskingPanelOpen && activeMaskId !== null)
  })
  const { spaceDown, viewRotation, rotateEaseBack, quickMenu, closeQuickMenu, openQuickMenu } = useViewerInput({
    stageRef,
    canvasPulseRef,
    geometry,
    imageId: image.id,
    gesturesEnabled: !image.unsupported
  })

  // ---- Cursor ------------------------------------------------------------
  // Default (no tool) is always the navigation grab cursor so panning/moving is
  // the primary gesture; tools that repurpose the cursor (heal/clone crosshair)
  // are toggles — press the tool again or Escape to return here.
  let cursorClass = ""
  if (spaceDown || activeTool === "none") cursorClass = "cursor-grab"
  else if (isRetouchTool(activeTool)) cursorClass = "cursor-crosshair"

  const showMaskGizmos =
    isMaskingPanelOpen &&
    (activeTool === "brush" || activeTool === "linear" || activeTool === "radial" || activeMaskId !== null)

  return (
    <div
      ref={stageRef}
      role="application"
      aria-label={t("develop.image-viewer.image-viewer")}
      aria-describedby={descriptionId}
      className={cn(
        "relative flex min-h-0 flex-1 touch-none select-none items-center justify-center overflow-hidden bg-canvas",
        cursorClass
      )}
    >
      {/* What the canvas shows, for people who cannot see it (SRS-A11-002): the photo, its size and how many edits it has */}
      <p id={descriptionId} className="sr-only">
        {t("develop.image-viewer.description", {
          photo: describePhoto(image, t),
          width: image.dimensions.width,
          height: image.dimensions.height,
          // Adjusted panels plus masks, from the saved settings: the history is per session, so it read "No edits"
          // for an edited photo after a reload.
          edits: countModifiedPanels(image.editSettings) + image.masks.length,
          view: beforeAfter ? t("develop.image-viewer.showing-original") : t("develop.image-viewer.showing-edited")
        })}
      </p>
      {/* GPU fallback notice */}
      {!pipeline.gpuAvailable && !gpuNoticeDismissed && (
        <div className="absolute inset-x-0 top-0 z-(--z-sheet) flex items-center justify-center gap-2 border-b border-panel-border bg-panel/95 px-3 py-1.5">
          <span className="text-xs text-status-warning">
            {t("develop.image-viewer.gpu-unavailable-reduced-quality")}
          </span>
          <IconTooltip label={t("develop.image-viewer.dismiss-gpu-notice")}>
            <Button
              variant="text"
              size="small"
              className="h-11 w-11 md:h-5 md:w-5"
              label={t("develop.image-viewer.dismiss-gpu-notice")}
              onClick={() => setGpuNoticeDismissed(true)}
              icon={<X className="h-3 w-3" aria-hidden="true" />}
            />
          </IconTooltip>
        </div>
      )}

      {/* Before badge */}
      {beforeAfter && !image.unsupported && (
        <Badge variant="secondary" className="absolute left-3 top-3 z-(--z-sheet) font-mono text-xs">
          {t("develop.image-viewer.before")}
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
            <ZoomTilesOverlay {...zoomTiles} />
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
                fullDispH={fullDispH}
                toImage={toImage}
                toDisplay={toDisplay}
              />
            )}
            {activeTool === "guided-upright" && hasOutput && <GuideUprightOverlay dispW={dispW} dispH={dispH} />}
          </div>

          {/* Space+drag pan layer sits above all overlays */}
          {spaceDown && <div className="absolute inset-0 z-(--z-sheet) cursor-grab" aria-hidden="true" />}

          <OpenPlaceholder image={image} loading={pipeline.loading} />
          {/* A failed open says so (OpenFailed) instead of a spinner that would never finish. */}
          {!pipeline.failed && (
            <OpenStatus
              loading={pipeline.loading}
              refining={pipeline.refining || rawPreview === "interim"}
              preview={rawPreview === "jpeg"}
              previewDetail={zoomTiles.previewDetail}
            />
          )}
          {pipeline.failed && <OpenFailed onRetry={pipeline.retry} missing={image.missing} />}

          {activeTool === "crop" && hasOutput && <CropToolbar imageAspect={outW / outH} />}
          {activeTool === "guided-upright" && hasOutput && <GuideUprightToolbar />}

          <div className="hidden md:contents">
            <ZoomControls displayScale={displayScale} isFit={zoom === 0} />
            <PhotoControls onRate={openQuickMenu} />
          </div>

          {quickMenu && activeTool === "none" && (
            <QuickRatingMenu image={image} point={quickMenu} onClose={closeQuickMenu} />
          )}
        </>
      )}
    </div>
  )
}
