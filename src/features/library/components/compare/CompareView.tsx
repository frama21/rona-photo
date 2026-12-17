import { useEffect, useMemo, useState } from "react"
import { Columns2, ImageOff, Layers, X } from "lucide-react"
import { useAppStore } from "@/app/stores"
import type { ImageRecord, Rating } from "@/core/entities/image-record"
import { useThumbnail } from "@/shared/services/catalog"
import { RatingStars } from "@/shared/components/rating"
import { Button, Skeleton, ToggleGroup, ToggleGroupItem, toast, IconTooltip } from "@/shared/components/ui"
import { cn } from "@/shared/helpers"
import { useT } from "@/shared/i18n"
import type { CompareMode } from "./types"
import { GRID_LAYOUT } from "./constants"
import { OverlayCompare } from "./OverlayCompare"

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
    <div // NOSONAR: a pointer shortcut inside a card whose buttons are real buttons; a role or key handler here would nest controls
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
