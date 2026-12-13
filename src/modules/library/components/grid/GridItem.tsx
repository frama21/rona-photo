import { SelectionMark } from "@/shared/components/ui/selection-mark"
import { memo, useRef, useState } from "react"
import { AlertTriangle, Check, ImageOff } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { useThumbnail } from "@/shared/services/catalog"
import { SyncStatusBadge } from "@/shared/components/sync-status"
import { PhotoMenuItems } from "@/shared/components/photo-menu"
import { CHIP, CatalogChips, EnhancedBadge, describePhoto } from "@/shared/components/rating"
import { ContextMenu, ContextMenuTrigger, Skeleton } from "@/shared/components/ui"
import { cn } from "@/shared/helpers/cn.helper"
import { useImageGestures } from "@/shared/hooks/use-image-gestures.hook"
import { useT } from "@/shared/i18n"
import { movePhotoInCollection } from "../../helpers/move-actions.helper"
import { useLibraryUiStore } from "../../stores/library-ui.store"
import type { GridItemProps } from "./types/grid-item.types"
import { fileExtension } from "./helpers/grid-item.helper"
import {
  handleCellClick,
  handleCellKeyDown,
  reorderDragHandlers,
  thumbVariant
} from "./helpers/grid-item-events.helper"
import { nameSharedElement } from "@/shared/services/view-transition.service"

/** One grid cell: square thumbnail + 28px meta strip (UID §6.2). */
export const GridItem = memo(function GridItem({
  image,
  visibleIds,
  thumbSize,
  reorderCollectionId,
  colIndex,
  tabbable,
  onFocusCell,
  isDesktop
}: GridItemProps) {
  const t = useT()

  const selected = useAppStore(s => s.catalog.selectedImageIds.includes(image.id))
  const isActive = useAppStore(s => s.catalog.activeImageId === image.id)
  const thumbUrl = useThumbnail(image, thumbVariant(thumbSize))
  const [isDragging, setIsDragging] = useState(false)
  const cellRef = useRef<HTMLDivElement>(null)

  // RAW files decode through libraw-wasm (Phase 3) — placeholder only when truly undecodable
  const noPreview = image.unsupported
  const thumb = thumbUrl ? (
    <img
      src={thumbUrl}
      alt={image.fileName}
      // The grid is virtualised (only visible rows exist), so native lazy loading adds nothing; decode off the main thread
      // and fade a photo in when it lands, so the skeleton hands over instead of snapping. One that is already decoded
      // when its row mounts (scrolling back) shows at once: no flicker.
      decoding="async"
      draggable={false}
      ref={el => void (el?.complete && el.setAttribute("data-loaded", ""))}
      onLoad={e => e.currentTarget.setAttribute("data-loaded", "")}
      onError={e => e.currentTarget.setAttribute("data-loaded", "")}
      className={cn(
        "h-full w-full object-contain opacity-0 transition-opacity duration-(--dur-base)",
        // The original was moved or deleted outside RONA: the cached thumbnail stays, dimmed (design-system MediaThumbnail).
        image.missing ? "data-loaded:opacity-45" : "data-loaded:opacity-100"
      )}
    />
  ) : (
    <Skeleton className="h-full w-full rounded-none" />
  )

  /**
   * Ids the context-menu actions apply to: selection when this image is part of it.
   * @returns The photo ids.
   */
  const targetIds = (): string[] => {
    const { selectedImageIds } = useAppStore.getState().catalog
    return selectedImageIds.includes(image.id) && selectedImageIds.length > 1 ? selectedImageIds : [image.id]
  }

  /** Opens this photo in Develop. */
  const openInDevelop = () => {
    const state = useAppStore.getState()
    state.catalog.focusImage(image.id)
    // The thumbnail morphs into the Develop photo (View Transition; a no-op where unsupported or motion is reduced).
    const thumb = cellRef.current?.querySelector("img")
    if (thumb) nameSharedElement(thumb, "photo")
    state.ui.setView("develop")
  }

  // Mobile long-press enters multi-select (UID §8.1) — Base UI's ContextMenu has its
  // own independent touch long-press, disabled below via `disabled={!isDesktop}` so
  // the two gestures don't fire on top of each other.
  useImageGestures(
    cellRef,
    {
      onLongPress: () => {
        const { catalog } = useAppStore.getState()
        catalog.selectImage(image.id)
        useLibraryUiStore.getState().setSelectionMode(true)
      }
    },
    !isDesktop
  )

  return (
    <ContextMenu disabled={!isDesktop}>
      <ContextMenuTrigger
        render={
          <div // NOSONAR: an ARIA grid of divs (virtualised rows), not an HTML table
            ref={cellRef}
            role="gridcell"
            data-image-id={image.id}
            aria-colindex={colIndex}
            aria-selected={selected}
            aria-label={describePhoto(image, t)}
            tabIndex={tabbable ? 0 : -1}
            onFocus={() => onFocusCell(image.id)}
            draggable={!!reorderCollectionId}
            {...reorderDragHandlers(reorderCollectionId, image.id, setIsDragging)}
            className={cn(
              "group flex h-full w-full flex-col overflow-hidden rounded-md transition-[scale,opacity] duration-(--dur-base) ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              reorderCollectionId ? "cursor-grab" : "cursor-pointer",
              isDragging && "opacity-40",
              image.flag === "reject" && !isDragging && "opacity-60",
              // A photo has its own colours, so the selection line is two layers: the page background inside, then 2 px strong accent.
              (selected || isActive) && "shadow-[0_0_0_2px_var(--bg),0_0_0_4px_var(--accent-strong)]",
              "active:scale-[0.97]"
            )}
            onClick={e => handleCellClick(e, image.id, visibleIds, isDesktop, openInDevelop)}
            onDoubleClick={openInDevelop}
            // Right-click on a photo outside the selection selects it first, so the menu visibly applies to it.
            onContextMenu={() => {
              if (!isDesktop) return
              const { catalog } = useAppStore.getState()
              if (!catalog.selectedImageIds.includes(image.id)) catalog.selectImage(image.id)
            }}
            onKeyDown={e => handleCellKeyDown(e, image.id, reorderCollectionId)}
          >
            <div
              className={cn(
                "relative min-h-0 flex-1 overflow-hidden bg-image-bg",
                // A flat light veil on hover (opacity only), instead of a filter on the whole thumbnail.
                "after:pointer-events-none after:absolute after:inset-0 after:bg-foreground after:opacity-0 after:transition-opacity after:duration-(--dur-fast)",
                "group-hover:after:opacity-[0.08]",
                isActive && "after:opacity-[0.04]"
              )}
            >
              {noPreview ? (
                <div
                  className="flex h-full w-full flex-col items-center justify-center gap-1 text-muted-foreground"
                  title={image.decodeError}
                >
                  <span className="rounded bg-surface-hover px-1.5 py-0.5 text-xs font-semibold">
                    {fileExtension(image.fileName)}
                  </span>
                  <ImageOff aria-hidden className="h-5 w-5" />
                  <span className="text-xs">{t("common.preview-unavailable")}</span>
                </div>
              ) : (
                thumb
              )}
              {image.missing && (
                <span
                  className={cn(CHIP, "pointer-events-none absolute left-1.5 top-1.5 px-1")}
                  title={t("metadata.describe-photo.missing")}
                >
                  <AlertTriangle aria-hidden className="size-3.5" />
                </span>
              )}
              {selected && isDesktop && <SelectionMark />}
              {/* Phones: a check in a larger disc, since "selected" has no other cue under a finger. */}
              {selected && !isDesktop && (
                <span className="absolute right-1.5 top-1.5 flex size-5 items-center justify-center rounded-full bg-accent text-on-accent">
                  <Check aria-hidden className="size-3.5" />
                </span>
              )}
              <CatalogChips rating={image.rating} colorLabel={image.colorLabel} flag={image.flag} />
              <SyncStatusBadge imageId={image.id} />
            </div>
            {/* 28px meta strip — mobile keeps just the filename + a RAW badge (UID §8.1); rating/label/flag/enhanced stay desktop-only. */}
            <div className="flex h-7 shrink-0 items-center gap-1 bg-panel px-1.5 transition-colors duration-(--dur-fast) group-hover:bg-surface-hover">
              {isDesktop && (
                <>
                  <EnhancedBadge enhanced={image.enhanced} />
                </>
              )}
              {!isDesktop && image.isRaw && (
                <span className="rounded bg-surface-hover px-1 py-0.5 text-xs font-semibold text-muted-foreground">
                  {t("common.raw")}
                </span>
              )}
              <span className="min-w-0 flex-1 truncate text-left text-xs text-muted-foreground">
                {image.fileName}
              </span>
            </div>
          </div>
        }
      />

      <PhotoMenuItems
        image={image}
        targetIds={targetIds}
        onEditInDevelop={openInDevelop}
        onEnhance={() => useAppStore.getState().ui.openModal("enhance", { imageIds: targetIds() })}
        onMove={reorderCollectionId ? dir => movePhotoInCollection(reorderCollectionId, image.id, dir) : undefined}
      />
    </ContextMenu>
  )
})
