/** Overlay compare of two photos: opacity slider, or a draggable split divider ("swipe"). */
import { useRef, useState } from "react"
import { ImageOff } from "lucide-react"
import type { ImageRecord } from "@/core/entities/image-record"
import { useThumbnail } from "@/shared/services/catalog"
import { Skeleton, Slider, Toggle } from "@/shared/components/ui"
import { cn } from "@/shared/helpers"
import { useT } from "@/shared/i18n"
import { SPLIT_LARGE_STEP, SPLIT_STEP } from "./constants"
import { clampPercent } from "./helpers"

export function OverlayCompare({ base, top }: Readonly<{ base: ImageRecord; top: ImageRecord }>) {
  const t = useT()

  const [opacity, setOpacity] = useState(50)
  const [swipe, setSwipe] = useState(false)
  const [split, setSplit] = useState(50)
  const frameRef = useRef<HTMLDivElement>(null)

  /**
   * Moves the split to the pointer's position.
   * @param e - The pointer event.
   */
  const updateSplitFromPointer = (e: React.PointerEvent) => {
    const frame = frameRef.current
    if (!frame) return
    const rect = frame.getBoundingClientRect()
    if (rect.width === 0) return
    setSplit(clampPercent(((e.clientX - rect.left) / rect.width) * 100))
  }

  /**
   * Moves the split handle with arrow, Home and End keys.
   * @param e - The keyboard event.
   */
  const onHandleKeyDown = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? SPLIT_LARGE_STEP : SPLIT_STEP
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      setSplit(s => clampPercent(s - step))
    } else if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      setSplit(s => clampPercent(s + step))
    } else if (e.key === "Home") {
      setSplit(0)
    } else if (e.key === "End") {
      setSplit(100)
    } else {
      return
    }
    e.preventDefault()
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Overlay controls */}
      <div className="flex h-10 shrink-0 flex-wrap items-center gap-3 border-b border-panel-border bg-toolbar px-3">
        <div className="flex min-w-0 items-center gap-2">
          <span
            id="overlay-opacity-label"
            className={cn("text-xs", swipe ? "text-muted-foreground/50" : "text-muted-foreground")}
          >
            {t("common.opacity")}
          </span>
          <Slider
            aria-labelledby="overlay-opacity-label"
            className="w-36"
            min={0}
            max={100}
            step={1}
            value={[opacity]}
            disabled={swipe}
            onValueChange={values => setOpacity(values[0] ?? 50)}
          />
          <span
            className={cn(
              "w-8 text-right text-xs tabular-nums",
              swipe ? "text-muted-foreground/50" : "text-muted-foreground"
            )}
          >
            {opacity}%
          </span>
        </div>
        <Toggle
          size="sm"
          pressed={swipe}
          onPressedChange={setSwipe}
          aria-label={t("compare.compare-view.toggle-split-swipe-mode")}
          className="h-6 px-2 text-xs"
        >
          {t("compare.compare-view.split")}
        </Toggle>
        {swipe && (
          <span className="hidden text-xs text-muted-foreground sm:block">
            {t("compare.compare-view.drag-the-divider-to")}
          </span>
        )}
      </div>

      {/* Stacked frame */}
      <div className="min-h-0 flex-1 p-2">
        <div
          ref={frameRef}
          className="relative h-full w-full overflow-hidden rounded-md border border-panel-border bg-image-bg"
        >
          <OverlayLayer image={base} />
          <OverlayLayer
            image={top}
            style={swipe ? { clipPath: `inset(0 ${100 - split}% 0 0)` } : { opacity: opacity / 100 }}
          />

          {swipe && (
            <div
              role="slider"
              tabIndex={0}
              aria-label={t("compare.compare-view.overlay-split-position")}
              aria-orientation="vertical"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(split)}
              aria-valuetext={`${Math.round(split)}%`}
              className="group absolute inset-y-0 z-(--z-sticky) w-4 -translate-x-1/2 cursor-ew-resize touch-none focus-visible:outline-none"
              style={{ left: `${split}%` }}
              onKeyDown={onHandleKeyDown}
              onPointerDown={e => {
                e.currentTarget.setPointerCapture(e.pointerId)
                updateSplitFromPointer(e)
              }}
              onPointerMove={e => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  updateSplitFromPointer(e)
                }
              }}
            >
              <div className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-selection group-focus-visible:ring-2 group-focus-visible:ring-ring" />
              <div className="absolute left-1/2 top-1/2 h-8 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-panel-border bg-panel shadow-md" />
            </div>
          )}

          {/* Which photo is which */}
          <span className="absolute bottom-1.5 left-1.5 max-w-[45%] truncate rounded bg-panel/80 px-1.5 py-0.5 text-xs text-muted-foreground">
            {swipe
              ? t("compare.compare-view.left", { name: top.fileName })
              : t("compare.compare-view.base", { name: base.fileName })}
          </span>
          <span className="absolute bottom-1.5 right-1.5 max-w-[45%] truncate rounded bg-panel/80 px-1.5 py-0.5 text-xs text-muted-foreground">
            {swipe
              ? t("compare.compare-view.right", { name: base.fileName })
              : t("compare.compare-view.top", { name: top.fileName })}
          </span>
        </div>
      </div>
    </div>
  )
}

function OverlayLayer({ image, style }: Readonly<{ image: ImageRecord; style?: React.CSSProperties }>) {
  const t = useT()
  const lgUrl = useThumbnail(image, "lg")
  const mdUrl = useThumbnail(image, "md")
  const url = lgUrl ?? mdUrl
  // RAW decodes through libraw-wasm (Phase 3) and has real thumbnails —
  // only genuinely undecodable files get the placeholder.
  const noPreview = image.unsupported
  const loaded = url ? (
    <img src={url} alt={image.fileName} draggable={false} className="h-full w-full select-none object-contain" />
  ) : (
    <Skeleton className="h-full w-full rounded-none" />
  )

  return (
    <div className="absolute inset-0" style={style}>
      {noPreview ? (
        <div
          className="flex h-full w-full flex-col items-center justify-center gap-1 text-muted-foreground"
          title={image.decodeError}
        >
          <ImageOff aria-hidden className="h-6 w-6" />
          <span className="text-xs">
            {t("compare.compare-view.preview-unavailable", { name: image.fileName })}
          </span>
        </div>
      ) : (
        loaded
      )}
    </div>
  )
}
