import { memo, useRef, useState } from "react"
import { Check, ImageOff } from "lucide-react"
import { useAppStore, type ThumbSizeSetting } from "@/app/stores"
import type { ImageRecord } from "@/shared/entities/image-record"
import { useThumbnail } from "@/shared/services/catalog"
import { PhotoMenuItems } from "@/shared/components/photo-menu"
import { ColorLabelDot, EnhancedBadge, FlagIcon, RatingStars, describePhoto } from "@/shared/components/rating"
import { ContextMenu, ContextMenuTrigger, Skeleton } from "@/shared/components/ui"
import { cn } from "@/shared/helpers/cn.helper"
import { useImageGestures } from "@/shared/hooks/use-image-gestures.hook"
import { useT } from "@/shared/i18n"
import { moveDirectionForKey } from "../../helpers/reorder.helper"
import { movePhotoInCollection } from "../../helpers/move-actions.helper"
import { useLibraryUiStore } from "../../stores/library-ui.store"

interface GridItemProps {
  image: ImageRecord
  /** Ids of all images currently visible in the grid, for shift-range select. */
  visibleIds: string[]
  thumbSize: ThumbSizeSetting
  /** When set, cells are draggable to reorder photos within this collection. */
  reorderCollectionId?: string | null
  /** 1-based column within the row, for grid semantics (SRS-LIB-004). */
  colIndex: number
  /** The one cell in the tab order (roving tabindex); the arrow keys move it. */
  tabbable: boolean
  onFocusCell: (id: string) => void
  /** App-wide mobile breakpoint, threaded from `ImageGrid` (avoids one `matchMedia` listener per cell). */
  isDesktop: boolean
}

/** Photo being dragged for in-collection reorder — module-scoped so a target cell reads it without prop threading. */
let draggedPhotoId: string | null = null

/**
 * The file's extension in capitals, for the badge.
 * @param fileName - The file name.
 * @returns The extension, or `?`.
 */
function fileExtension(fileName: string): string {
  const dot = fileName.lastIndexOf(".")
  return dot >= 0 ? fileName.slice(dot + 1).toUpperCase() : "?"
}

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
  const thumbUrl = useThumbnail(image, thumbSize === "small" ? "sm" : thumbSize === "large" ? "lg" : "md")
  const [isDragging, setIsDragging] = useState(false)
  const cellRef = useRef<HTMLDivElement>(null)

  // RAW files decode through libraw-wasm (Phase 3) — placeholder only when truly undecodable
  const noPreview = image.unsupported

  /**
   * Ids the context-menu actions apply to: selection when this image is part of it.
   * @returns The photo ids.
   */
  const targetIds = (): string[] => {
    const { selectedImageIds } = useAppStore.getState().catalog
    return selected && selectedImageIds.length > 1 ? selectedImageIds : [image.id]
  }

  /** Opens this photo in Develop. */
  const openInDevelop = () => {
    const state = useAppStore.getState()
    state.catalog.focusImage(image.id)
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
          <div
            ref={cellRef}
            role="gridcell"
            data-image-id={image.id}
            aria-colindex={colIndex}
            aria-selected={selected}
            aria-label={describePhoto(image, t)}
            tabIndex={tabbable ? 0 : -1}
            onFocus={() => onFocusCell(image.id)}
            draggable={!!reorderCollectionId}
            onDragStart={
              reorderCollectionId
                ? () => {
                    draggedPhotoId = image.id
                    setIsDragging(true)
                  }
                : undefined
            }
            onDragEnd={
              reorderCollectionId
                ? () => {
                    draggedPhotoId = null
                    setIsDragging(false)
                  }
                : undefined
            }
            onDragOver={
              reorderCollectionId
                ? e => {
                    if (draggedPhotoId && draggedPhotoId !== image.id) e.preventDefault()
                  }
                : undefined
            }
            onDrop={
              reorderCollectionId
                ? e => {
                    e.preventDefault()
                    if (draggedPhotoId && draggedPhotoId !== image.id) {
                      useAppStore
                        .getState()
                        .catalog.reorderInCollection(reorderCollectionId, draggedPhotoId, image.id)
                    }
                    draggedPhotoId = null
                  }
                : undefined
            }
            className={cn(
              "group flex h-full w-full flex-col overflow-hidden rounded-md transition duration-(--dur-base) ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              reorderCollectionId ? "cursor-grab" : "cursor-pointer",
              isDragging && "opacity-40",
              (selected || isActive) && "ring-2 ring-selection",
              !isDesktop && "active:scale-[0.97]"
            )}
            onClick={e => {
              const { catalog } = useAppStore.getState()
              if (e.shiftKey) catalog.rangeSelectTo(image.id, visibleIds)
              else if (e.metaKey || e.ctrlKey) catalog.toggleSelection(image.id)
              else if (useLibraryUiStore.getState().selectionMode) catalog.toggleSelection(image.id)
              else if (!isDesktop) openInDevelop()
              else catalog.selectImage(image.id)
            }}
            onDoubleClick={openInDevelop}
            onKeyDown={e => {
              const dir = reorderCollectionId ? moveDirectionForKey(e) : null
              if (reorderCollectionId && dir) {
                e.preventDefault()
                e.stopPropagation()
                movePhotoInCollection(reorderCollectionId, image.id, dir)
                return
              }
              if (e.key === " ") {
                e.preventDefault()
                useAppStore.getState().catalog.toggleSelection(image.id)
                return
              }
              if (e.key === "Enter") {
                useAppStore.getState().catalog.selectImage(image.id)
              }
            }}
          >
            <div
              className={cn(
                "relative min-h-0 flex-1 overflow-hidden bg-image-bg transition-[filter]",
                "group-hover:brightness-110",
                isActive && "brightness-105"
              )}
            >
              {noPreview ? (
                <div
                  className="flex h-full w-full flex-col items-center justify-center gap-1 text-muted-foreground"
                  title={image.decodeError}
                >
                  <span className="rounded bg-surface-hover px-1.5 py-0.5 text-xs font-semibold tracking-wide">
                    {fileExtension(image.fileName)}
                  </span>
                  <ImageOff aria-hidden className="h-5 w-5" />
                  <span className="text-xs">{t("common.preview-unavailable")}</span>
                </div>
              ) : thumbUrl ? (
                <img
                  src={thumbUrl}
                  alt={image.fileName}
                  loading="lazy"
                  draggable={false}
                  className="h-full w-full object-contain"
                />
              ) : (
                <Skeleton className="h-full w-full rounded-none" />
              )}
              {selected && (
                <span
                  aria-hidden
                  className="animate-fade-in absolute left-1.5 top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-selection text-primary-foreground"
                >
                  <Check className="h-3 w-3" />
                </span>
              )}
            </div>
            {/* 28px meta strip — mobile keeps just the filename + a RAW badge (UID §8.1); rating/label/flag/enhanced stay desktop-only. */}
            <div className="flex h-7 shrink-0 items-center gap-1 bg-panel px-1.5">
              {isDesktop && (
                <>
                  <RatingStars rating={image.rating} size="sm" readOnly />
                  <ColorLabelDot label={image.colorLabel} size={7} />
                  <FlagIcon flag={image.flag} />
                  <EnhancedBadge enhanced={image.enhanced} />
                </>
              )}
              {!isDesktop && image.isRaw && (
                <span className="rounded bg-surface-hover px-1 py-0.5 text-[10px] font-semibold tracking-wide text-muted-foreground">
                  {t("common.raw")}
                </span>
              )}
              <span className="min-w-0 flex-1 truncate text-right text-xs text-muted-foreground">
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
