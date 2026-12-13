import { useEffect, useMemo, useRef, useState } from "react"
import { Columns2, ImageOff, Layers, X } from "lucide-react"
import { useAppStore } from "@/app/stores"
import type { ImageRecord, Rating } from "@/shared/entities/image-record"
import { useThumbnail } from "@/shared/services/catalog"
import { RatingStars } from "@/shared/components/rating"
import {
  Button,
  Skeleton,
  Slider,
  Toggle,
  ToggleGroup,
  ToggleGroupItem,
  toast,
  IconTooltip
} from "@/shared/components/ui"
import { cn } from "@/shared/helpers/cn.helpers"
import { useT } from "@/shared/i18n"
import type { CompareMode } from "./types/compare-view.types"
import { GRID_LAYOUT, SPLIT_STEP, SPLIT_LARGE_STEP } from "./constants/compare-view.constants"
import { clampPercent } from "./helpers/compare-view.helpers"

/**
 * Compare view (PRD FR-CAT-005).
 *
 * Side by side (survey) mode: 2–4 selected photos are shown next to each
 * other. The X button on a cell eliminates that photo from the selection.
 * When only one photo remains it is declared the winner: a success toast
 * fires and the view switches back to the grid with the winner selected.
 *
 * Overlay mode (exactly 2 photos): both previews are stacked in one frame.
 * The top image's opacity is slider-controlled, or a draggable vertical
 * divider reveals a left/right split ("swipe" mode).
 */
export function CompareView() {
  const t = useT()

  const images = useAppStore(s => s.catalog.images)
  const selectedIds = useAppStore(s => s.catalog.selectedImageIds)
  const [mode, setMode] = useState<CompareMode>("side-by-side")

  const compared = useMemo(() => {
    const byId = new Map(images.map(img => [img.id, img]))
    return selectedIds
      .map(id => byId.get(id))
      .filter((img): img is ImageRecord => img != null)
      .slice(0, 4)
  }, [images, selectedIds])

  // Overlay needs exactly two photos; fall back when the selection changes.
  useEffect(() => {
    if (mode === "overlay" && compared.length !== 2) setMode("side-by-side")
  }, [mode, compared.length])

  // Winner / empty resolution
  useEffect(() => {
    const state = useAppStore.getState()
    if (state.catalog.view !== "compare") return
    if (compared.length === 1) {
      const winner = compared[0]
      toast({ type: "success", title: t("compare.compare-view.winner", { name: winner.fileName }) })
      state.catalog.selectImage(winner.id)
      state.catalog.setView("grid")
    } else if (compared.length === 0) {
      state.catalog.setView("grid")
    }
  }, [compared, t])

  if (compared.length < 2) return null

  const overlayActive = mode === "overlay" && compared.length === 2
  const base = compared[0]
  const top = compared[1]

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-canvas">
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-panel-border bg-toolbar px-3">
        <span className="hidden truncate text-xs text-muted-foreground sm:block">
          {overlayActive ? t("compare.compare-view.hint-overlay") : t("compare.compare-view.hint-eliminate")}
        </span>
        <ToggleGroup
          type="single"
          size="sm"
          aria-label={t("compare.compare-view.compare-mode")}
          value={mode}
          onValueChange={v => {
            if (v) setMode(v as CompareMode)
          }}
        >
          <ToggleGroupItem
            value="side-by-side"
            aria-label={t("compare.compare-view.side-by-side-mode")}
            className="h-6 px-2 text-xs"
          >
            <Columns2 aria-hidden className="size-3.5!" />
            {t("compare.compare-view.side-by-side")}
          </ToggleGroupItem>
          <ToggleGroupItem
            value="overlay"
            aria-label={t("compare.compare-view.overlay-mode")}
            className="h-6 px-2 text-xs"
            disabled={compared.length !== 2}
          >
            <Layers aria-hidden className="size-3.5!" />
            {t("compare.compare-view.overlay")}
          </ToggleGroupItem>
        </ToggleGroup>
        <Button
          variant="text"
          size="small"
          className="h-6"
          onClick={() => useAppStore.getState().catalog.setView("grid")}
        >
          {t("compare.compare-view.back-to-grid")}
        </Button>
      </div>
      {overlayActive ? (
        <OverlayCompare base={base} top={top} />
      ) : (
        <div
          className={`grid min-h-0 flex-1 gap-2 p-2 ${GRID_LAYOUT[compared.length] ?? "grid-cols-2 grid-rows-2"}`}
        >
          {compared.map(image => (
            <CompareCell key={image.id} image={image} />
          ))}
        </div>
      )}
    </div>
  )
}

function CompareCell({ image }: Readonly<{ image: ImageRecord }>) {
  const t = useT()

  // 'lg' with a 'md' fallback — both are regenerated in step with Develop; the
  // 1280px 'lg' is plenty for a compare cell and coalesces into one regen job.
  const lgUrl = useThumbnail(image, "lg")
  const mdUrl = useThumbnail(image, "md")
  const url = lgUrl ?? mdUrl
  // RAW decodes through libraw-wasm (Phase 3) and has real thumbnails —
  // only genuinely undecodable files get the placeholder.
  const noPreview = image.unsupported
  const isActive = useAppStore(s => s.catalog.activeImageId === image.id)
  const loaded = url ? (
    <img src={url} alt={image.fileName} className="h-full w-full object-contain" />
  ) : (
    <Skeleton className="h-full w-full rounded-none" />
  )

  return (
    // A pointer shortcut that only moves the active photo (the metadata panel follows it); the buttons inside stay the keyboard path.
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events
    <div
      onClick={() => useAppStore.getState().catalog.focusImage(image.id)}
      className={cn(
        "relative flex min-h-0 flex-col overflow-hidden rounded-md border bg-image-bg",
        isActive ? "border-accent-strong ring-2 ring-accent-strong" : "border-panel-border"
      )}
    >
      <div className="relative min-h-0 flex-1">
        {noPreview ? (
          <div
            className="flex h-full w-full flex-col items-center justify-center gap-1 text-muted-foreground"
            title={image.decodeError}
          >
            <ImageOff aria-hidden className="h-6 w-6" />
            <span className="text-xs">{t("common.preview-unavailable")}</span>
          </div>
        ) : (
          loaded
        )}
        <IconTooltip label={t("compare.compare-view.eliminate", { name: image.fileName })}>
          <Button
            variant="tonal"
            size="small"
            label={t("compare.compare-view.eliminate", { name: image.fileName })}
            className="absolute right-1.5 top-1.5 h-7 w-7"
            onClick={() => useAppStore.getState().catalog.toggleSelection(image.id)}
            icon={<X aria-hidden className="size-4! text-status-error" />}
          />
        </IconTooltip>
      </div>
      <div className="flex shrink-0 flex-col gap-0.5 bg-panel px-2 py-1">
        <span className="min-w-0 truncate text-xs text-foreground">{image.fileName}</span>
        <RatingStars
          rating={image.rating}
          size="sm"
          onChange={(r: Rating) => useAppStore.getState().catalog.setRating([image.id], r)}
        />
      </div>
    </div>
  )
}

function OverlayCompare({ base, top }: Readonly<{ base: ImageRecord; top: ImageRecord }>) {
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
