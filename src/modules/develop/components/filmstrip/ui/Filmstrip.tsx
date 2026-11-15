/**
 * Filmstrip (UID §6.2): horizontal virtualized thumbnail strip shown at the
 * bottom of Library loupe / Develop views. Collapses to a thin reopen bar.
 */

import { scrollBehavior } from "@/shared/helpers/motion.helper"
import { useEffect, useMemo, useRef, useState } from "react"
import { DESKTOP_QUERY } from "@/app/config/breakpoints.config"
import { useVirtualRange } from "@/shared/hooks/use-virtual-range.hook"
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, RefreshCw, Star, Zap } from "lucide-react"
import { useAppStore } from "@/app/stores"
import type { ImageRecord } from "@/shared/entities/image-record"
import { useThumbnail, visibleImages } from "@/shared/services/catalog"
import { SyncStatusBadge } from "@/shared/components/sync-status"
import { EnhancedBadge, describePhoto } from "@/shared/components/rating"
import { useT } from "@/shared/i18n"
import { cn } from "@/shared/helpers/cn.helper"
import { Skeleton, IconTooltip } from "@/shared/components/ui"
import { useEditorStore } from "../../../stores/editor.store"
import { LABEL_BG, GAP } from "@/modules/develop/components/filmstrip/constants/filmstrip.constant"
import type { FilmstripProps } from "@/modules/develop/components/filmstrip/types/filmstrip.types"

function FilmstripCell({
  image,
  active,
  selected,
  tabbable,
  onClick,
  onDoubleClick
}: Readonly<{
  image: ImageRecord
  active: boolean
  /** In the selection (for Sync) without being the one viewed: a 2 px `border-strong` line. */
  selected: boolean
  /** The one cell in the tab order (roving tabindex): the active photo. */
  tabbable: boolean
  onClick: (e: React.MouseEvent) => void
  onDoubleClick: () => void
}>) {
  const t = useT()
  const url = useThumbnail(image, "sm")
  return (
    <button // NOSONAR: virtualised thumbnail strip; a native <option> cannot render images
      type="button"
      role="option"
      data-image-id={image.id}
      tabIndex={tabbable ? 0 : -1}
      aria-selected={active}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      aria-label={describePhoto(image, t)}
      className={cn(
        "relative h-full w-full overflow-hidden rounded-lg border border-border bg-canvas",
        "focus-inset focus-visible:outline-none",
        // The one being viewed: a 2 px accent-strong line inside the item (design guide, Filmstrip).
        active && "border-transparent"
      )}
    >
      {url ? (
        <img src={url} alt="" draggable={false} className="h-full w-full select-none object-cover" />
      ) : (
        <Skeleton className="h-full w-full" />
      )}
      {/* The ring is drawn over the picture: an inset shadow on the button would sit under the image. */}
      {(active || selected) && (
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-0 rounded-lg ring-2 ring-inset",
            active ? "ring-accent-strong" : "ring-border-strong"
          )}
        />
      )}
      <SyncStatusBadge imageId={image.id} compact />
      {image.enhanced && (
        <span className="absolute right-1 top-1 flex items-center rounded bg-black/50 p-0.5">
          <EnhancedBadge enhanced={image.enhanced} />
        </span>
      )}
      {(image.rating > 0 || image.colorLabel !== "none") && (
        <span className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-black/60 px-1 pb-0.5 pt-2">
          {image.rating > 0 && (
            <span className="flex" aria-label={t("metadata.describe-photo.stars", { count: image.rating })}>
              {Array.from({ length: image.rating }, (_, i) => (
                <Star key={i} className="h-2 w-2 text-rating-star" fill="currentColor" aria-hidden="true" />
              ))}
            </span>
          )}
          {image.colorLabel !== "none" && (
            <span
              className={cn("ml-auto h-2 w-2 rounded-full", LABEL_BG[image.colorLabel])}
              aria-label={t("metadata.describe-photo.label", {
                color: t(`metadata.color-label.${image.colorLabel}`)
              })}
            />
          )}
        </span>
      )}
    </button>
  )
}

function FilmstripContent() {
  const t = useT()

  const images = useAppStore(s => s.catalog.images)
  const filter = useAppStore(s => s.catalog.filter)
  const sort = useAppStore(s => s.catalog.sort)
  const collections = useAppStore(s => s.catalog.collections)
  const smartCollections = useAppStore(s => s.catalog.smartCollections)
  const activeImageId = useAppStore(s => s.catalog.activeImageId)
  const selectedIds = useAppStore(s => s.catalog.selectedImageIds)

  const items = useMemo(
    () => visibleImages(images, filter, sort, collections, smartCollections),
    [images, filter, sort, collections, smartCollections]
  )

  const [isDesktop, setIsDesktop] = useState(
    () => typeof window !== "undefined" && window.matchMedia(DESKTOP_QUERY).matches
  )
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP_QUERY)
    /**
     * Tracks whether the desktop layout applies.
     * @param e - The media-query change.
     * @returns Nothing.
     */
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches)
    mq.addEventListener("change", onChange)
    return () => mq.removeEventListener("change", onChange)
  }, [])
  // Design guide: 72 px high items in a 88 px strip (48 in 64 on a phone), 3:2.
  const cellHeight = isDesktop ? 72 : 48
  const cellWidth = cellHeight * 1.5

  const scrollRef = useRef<HTMLDivElement>(null)
  const {
    items: cells,
    totalSize,
    scrollToIndex
  } = useVirtualRange({
    scrollRef,
    count: items.length,
    itemSize: cellWidth + GAP,
    overscan: 10,
    horizontal: true
  })

  // Keep the active image in view
  useEffect(() => {
    if (!activeImageId) return
    const index = items.findIndex(i => i.id === activeImageId)
    if (index >= 0) scrollToIndex(index, "auto")
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeImageId, items])

  /**
   * Makes a photo active (and opens it in Develop when there); with Ctrl/⌘ or Shift it adds to the selection instead.
   * @param id - The photo id.
   * @param e - The click, for its modifier keys.
   */
  const handleClick = (id: string, e?: React.MouseEvent) => {
    const s = useAppStore.getState()
    // Ctrl/⌘ + click and Shift + click add to the selection for Sync; the photo being edited does not change.
    if (e && (e.ctrlKey || e.metaKey)) {
      const viewing = s.catalog.activeImageId
      s.catalog.toggleSelection(id)
      if (viewing) s.catalog.focusImage(viewing)
      return
    }
    if (e?.shiftKey) {
      s.catalog.rangeSelectTo(
        id,
        items.map(i => i.id)
      )
      return
    }
    s.catalog.setActiveImage(id)
    if (s.ui.view === "develop") useEditorStore.getState().openInEditor(id)
  }

  /**
   * Opens a photo in Develop.
   * @param id - The photo id.
   */
  const handleDoubleClick = (id: string) => {
    const s = useAppStore.getState()
    s.catalog.setActiveImage(id)
    s.ui.setView("develop")
  }

  // The tab stop stays mounted even when scrolled out of the window, so Tab can always reach the strip.
  const tabIndex = items.findIndex(
    i => i.id === (items.some(x => x.id === activeImageId) ? activeImageId : items[0]?.id)
  )
  const mountedCells =
    tabIndex < 0 || cells.some(c => c.index === tabIndex)
      ? cells
      : [...cells, { index: tabIndex, start: tabIndex * (cellWidth + GAP) }]

  // ---- Keyboard (SRS-CTL-018): one tab stop; ←/→ move to (and open) the neighbour, Home/End the ends ----------------
  const tabId = items.some(i => i.id === activeImageId) ? activeImageId : (items[0]?.id ?? null)
  const pendingFocus = useRef(false)
  /**
   * Moves through the strip with arrows, Home and End; Enter opens the focused photo.
   * @param e - The keyboard event.
   */
  const onListKeyDown = (e: React.KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const from = Math.max(
      0,
      items.findIndex(i => i.id === tabId)
    )
    const targets: Record<string, number> = {
      ArrowLeft: Math.max(0, from - 1),
      ArrowRight: Math.min(items.length - 1, from + 1),
      Home: 0,
      End: items.length - 1
    }
    const to = Object.hasOwn(targets, e.key) ? targets[e.key] : -1
    if (to < 0 || items.length === 0) return
    e.preventDefault()
    e.stopPropagation() // the global ←/→ "previous/next photo" must not also fire
    pendingFocus.current = true
    scrollToIndex(to, "auto")
    handleClick(items[to].id)
  }
  useEffect(() => {
    if (!pendingFocus.current || !tabId) return
    const cell = scrollRef.current?.querySelector<HTMLElement>(`[data-image-id="${CSS.escape(tabId)}"]`)
    if (cell) {
      pendingFocus.current = false
      cell.focus({ preventScroll: true })
    }
  })

  /**
   * Scrolls the strip by about one screen.
   * @param direction - -1 left, 1 right.
   */
  const scrollByPage = (direction: -1 | 1) => {
    const el = scrollRef.current
    if (!el) return
    el.scrollBy({ left: direction * el.clientWidth * 0.9, behavior: scrollBehavior() })
  }

  return (
    <div className="flex h-full items-stretch">
      <IconTooltip label={t("develop.filmstrip.hide-filmstrip")}>
        <button
          type="button"
          aria-label={t("develop.filmstrip.scroll-filmstrip-left")}
          onClick={() => scrollByPage(-1)}
          className="flex w-11 shrink-0 items-center justify-center text-muted-foreground hover:bg-surface-hover hover:text-foreground focus-inset focus-visible:outline-none md:w-8"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
      </IconTooltip>

      <div // NOSONAR: virtualised thumbnail strip; a native <select> cannot render images
        ref={scrollRef}
        className="min-w-0 flex-1 overflow-x-auto overflow-y-hidden"
        role="listbox"
        tabIndex={-1} // the options hold focus (roving tabindex)
        aria-label={t("develop.filmstrip.filmstrip")}
        aria-orientation="horizontal"
        onKeyDown={onListKeyDown}
      >
        {items.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
            {t("develop.filmstrip.no-photos-match-the")}
          </div>
        ) : (
          <div className="relative h-full" style={{ width: `${totalSize}px` }}>
            {mountedCells.map(vi => {
              const image = items[vi.index]
              return (
                <div // NOSONAR: layout-only positioning wrapper between listbox and option
                  key={image.id}
                  role="presentation"
                  className="absolute top-1/2"
                  style={{
                    width: `${cellWidth}px`,
                    height: `${cellHeight}px`,
                    transform: `translateX(${vi.start + GAP / 2}px) translateY(-50%)`
                  }}
                >
                  <FilmstripCell
                    image={image}
                    active={image.id === activeImageId}
                    selected={selectedIds.includes(image.id)}
                    tabbable={image.id === tabId}
                    onClick={e => handleClick(image.id, e)}
                    onDoubleClick={() => handleDoubleClick(image.id)}
                  />
                </div>
              )
            })}
          </div>
        )}
      </div>
      <button
        type="button"
        aria-label={t("develop.filmstrip.scroll-filmstrip-right")}
        onClick={() => scrollByPage(1)}
        className="flex w-11 shrink-0 items-center justify-center text-muted-foreground hover:bg-surface-hover hover:text-foreground focus-inset focus-visible:outline-none md:w-8"
      >
        <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  )
}

export function Filmstrip({ safeAreaBottom = true }: Readonly<FilmstripProps>) {
  const t = useT()

  const filmstripVisible = useAppStore(s => s.ui.filmstripVisible)
  const toggleFilmstrip = useAppStore(s => s.ui.toggleFilmstrip)
  const view = useAppStore(s => s.ui.view)
  const selectedCount = useAppStore(s => s.catalog.selectedImageIds.length)
  const openModal = useAppStore(s => s.ui.openModal)
  const autoSync = useAppStore(s => s.ui.autoSync)
  const setAutoSync = useAppStore(s => s.ui.setAutoSync)

  const showSync = view === "develop" && selectedCount > 1

  if (!filmstripVisible) {
    return (
      <div
        className={cn(
          "relative border-t border-border bg-surface",
          safeAreaBottom ? "h-[calc(0.75rem+env(safe-area-inset-bottom))] md:h-3" : "h-3"
        )}
      >
        <IconTooltip label={t("develop.filmstrip.show-filmstrip")}>
          <button
            type="button"
            aria-label={t("develop.filmstrip.show-filmstrip")}
            onClick={toggleFilmstrip}
            className="absolute right-2 -top-5 z-(--z-sticky) flex h-11 w-11 items-center justify-center rounded-full border border-panel-border bg-panel text-muted-foreground shadow-sm hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:-top-3 md:h-6 md:w-6"
          >
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </IconTooltip>
      </div>
    )
  }

  return (
    <div
      className={cn(
        "relative border-t border-border bg-surface md:h-22 md:pb-0",
        safeAreaBottom ? "h-[calc(4rem+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)]" : "h-16"
      )}
    >
      <button
        type="button"
        aria-label={t("develop.filmstrip.hide-filmstrip")}
        onClick={toggleFilmstrip}
        className="absolute right-2 -top-5 z-(--z-sticky) flex h-11 w-11 items-center justify-center rounded-full border border-panel-border bg-panel text-muted-foreground shadow-sm hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:-top-3 md:h-6 md:w-6"
      >
        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      {showSync && (
        <div className="absolute left-2 -top-5 z-10 flex items-center gap-1 md:-top-3">
          <button
            type="button"
            onClick={() => openModal("preset-sync")}
            className="flex h-11 items-center gap-1 rounded-full border border-panel-border bg-panel px-3 text-xs text-muted-foreground shadow-sm hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:h-6 md:px-2"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            {t("develop.filmstrip.sync")}
          </button>
          {/* Auto-Sync (PRD FR-PRE-003). Lit while armed, because every edit
              you make from here lands on the whole selection. */}
          <button
            type="button"
            aria-pressed={autoSync}
            title={t("develop.filmstrip.auto-sync-apply-each")}
            onClick={() => setAutoSync(!autoSync)}
            className={cn(
              "flex h-11 items-center gap-1 rounded-full border px-3 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:h-6 md:px-2",
              autoSync
                ? "border-selection bg-selection/20 text-foreground"
                : "border-panel-border bg-panel text-muted-foreground hover:text-foreground"
            )}
          >
            <Zap className="h-3 w-3" aria-hidden="true" />
            {t("develop.filmstrip.auto-sync")}
          </button>
        </div>
      )}

      <FilmstripContent />
    </div>
  )
}
