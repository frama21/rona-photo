import { useEffect, useMemo, useRef, useState } from "react"
import { DESKTOP_QUERY } from "@/app/config"
import { ImageOff } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { visibleImages } from "@/shared/services/catalog"
import { Button } from "@/shared/components/ui"
import { computeGridLayout, gridNavigate } from "@/shared/helpers"
import { useVirtualRange } from "@/shared/hooks"
import { useGridChangeAnimation } from "../../hooks"
import { GridItem } from "./GridItem"
import { GridToolbar } from "./GridToolbar"
import { announce } from "@/shared/components/a11y"
import { useT } from "@/shared/i18n"
import {
  GAP,
  META_STRIP,
  MOBILE_BREAKPOINT,
  MOBILE_CELL_WIDTH,
  PADDING,
  SELECTION_BAR_SPACE,
  TARGET_CELL_WIDTH
} from "./constants"

/** Virtualized library grid with toolbar (UID §6.2, PRD FR-CAT-004). */
export function ImageGrid() {
  const t = useT()

  const images = useAppStore(s => s.catalog.images)
  const filter = useAppStore(s => s.catalog.filter)
  const sort = useAppStore(s => s.catalog.sort)
  const collections = useAppStore(s => s.catalog.collections)
  const smartCollections = useAppStore(s => s.catalog.smartCollections)
  const thumbSize = useAppStore(s => s.catalog.gridThumbSize)
  const selectedCount = useAppStore(s => s.catalog.selectedImageIds.length)

  // App-wide mobile breakpoint (UID §8.1) — distinct from the grid's own
  // container-width check below, which only sizes thumbnail cells.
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

  const visible = useMemo(
    () => visibleImages(images, filter, sort, collections, smartCollections),
    [images, filter, sort, collections, smartCollections]
  )
  const visibleIds = useMemo(() => visible.map(img => img.id), [visible])

  // Tell screen-reader users what a filter, search or collection change left in the grid (not on first render).
  const visibleCount = useRef(visible.length)
  visibleCount.current = visible.length
  const filterSeen = useRef(filter)
  useEffect(() => {
    if (filterSeen.current === filter) return
    filterSeen.current = filter
    announce(t("library.image-grid.results", { count: visibleCount.current }))
  }, [filter, t])

  const parentRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    const el = parentRef.current
    if (!el) return
    const ro = new ResizeObserver(entries => {
      const entry = entries[0]
      if (entry) setWidth(entry.contentRect.width)
    })
    ro.observe(el)
    setWidth(el.clientWidth)
    return () => ro.disconnect()
  }, [])

  const cellTarget =
    width > 0 && width < MOBILE_BREAKPOINT ? MOBILE_CELL_WIDTH[thumbSize] : TARGET_CELL_WIDTH[thumbSize]
  const {
    columns,
    cellWidth: colWidth,
    rowHeight,
    rowCount
  } = computeGridLayout({
    width,
    padding: PADDING,
    gap: GAP,
    targetCellWidth: cellTarget,
    minColumns: 2,
    metaHeight: META_STRIP,
    count: visible.length
  })

  const {
    items: virtualRows,
    totalSize,
    scrollToIndex
  } = useVirtualRange({
    scrollRef: parentRef,
    count: rowCount,
    itemSize: rowHeight + GAP,
    overscan: 4,
    // One saved position per collection, so switching collection doesn't land at another one's offset.
    restoreKey: `library-grid:${filter.collectionId ?? "all"}`
  })

  // ---- Grid keyboard (SRS-LIB-004): one cell in the tab order, arrows/Page/Home/End move it ----------------------------
  const activeImageId = useAppStore(s => s.catalog.activeImageId)
  const [focusId, setFocusId] = useState<string | null>(null)
  const pendingFocus = useRef(false)
  const gridRef = useRef<HTMLDivElement>(null)
  // an id that is no longer visible falls back to the first cell
  const focusIndex = Math.max(0, visibleIds.indexOf(focusId ?? activeImageId ?? ""))
  const tabId = visibleIds[focusIndex] ?? null

  // The row holding the tab stop stays mounted even when scrolled far away, so Tab can always enter the grid.
  const focusRow = Math.floor(focusIndex / columns)
  const rows = useMemo(() => {
    if (visible.length === 0 || virtualRows.some(r => r.index === focusRow)) return virtualRows
    return [...virtualRows, { index: focusRow, start: focusRow * (rowHeight + GAP) }]
  }, [virtualRows, focusRow, rowHeight, visible.length])

  // A filter, sort, removal or undo glides/fades the cells instead of teleporting them.
  useGridChangeAnimation({ scrollRef: parentRef, gridRef, rows, visibleIds, columns, colWidth, rowHeight })

  /**
   * Moves focus through the grid with arrows, Page and Home/End keys.
   * @param e - The keyboard event.
   */
  const onGridKeyDown = (e: React.KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const viewport = parentRef.current?.clientHeight ?? 0
    const next = gridNavigate(focusIndex, e.key, {
      columns,
      count: visible.length,
      pageRows: Math.max(1, Math.floor(viewport / (rowHeight + GAP)))
    })
    if (next === null) return
    e.preventDefault()
    e.stopPropagation() // the global ←/→ "previous/next photo" must not also fire
    const id = visibleIds[next]
    setFocusId(id)
    pendingFocus.current = true
    scrollToIndex(Math.floor(next / columns), "auto")
    if (e.shiftKey) useAppStore.getState().catalog.rangeSelectTo(id, visibleIds)
  }

  // Focus the target cell as soon as it is in the DOM (scrolling may have to render its row first).
  useEffect(() => {
    if (!pendingFocus.current || !tabId) return
    const cell = gridRef.current?.querySelector<HTMLElement>(`[data-image-id="${CSS.escape(tabId)}"]`)
    if (cell) {
      pendingFocus.current = false
      cell.focus({ preventScroll: false })
    }
  })

  // A filter or collection change can leave the selection entirely out of view: drop it so the bar never counts photos
  // the user cannot see.
  const hasSelection = selectedCount > 0
  useEffect(() => {
    if (!hasSelection) return
    const selected = useAppStore.getState().catalog.selectedImageIds
    const shown = new Set(visibleIds)
    if (!selected.some(id => shown.has(id))) useAppStore.getState().catalog.clearSelection()
  }, [hasSelection, visibleIds])

  const reorderCollectionId = sort.field === "custom" && filter.collectionId ? filter.collectionId : null

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <GridToolbar isDesktop={isDesktop} />

      {/* Grid body */}
      <div ref={parentRef} className="relative min-h-0 flex-1 overflow-y-auto bg-canvas">
        {visible.length === 0 ? (
          <EmptyState
            hasImages={images.length > 0}
            collectionEmpty={!!collections.find(c => c.id === filter.collectionId && c.imageIds.length === 0)}
          />
        ) : (
          <div
            ref={gridRef}
            role="grid"
            tabIndex={-1} // the cells hold focus (roving tabindex); this only lets a click on the gap land here
            aria-label={t("library.image-grid.photo-grid")}
            aria-multiselectable="true"
            aria-rowcount={rowCount}
            aria-colcount={columns}
            onKeyDown={onGridKeyDown}
            className="relative w-full"
            // Room under the last row for the floating selection bar (desktop) so it never covers a photo.
            style={{ height: totalSize + PADDING * 2 + (isDesktop && hasSelection ? SELECTION_BAR_SPACE : 0) }}
          >
            {rows.map(row => {
              const start = row.index * columns
              const rowImages = visible.slice(start, start + columns)
              return (
                <div
                  key={row.index}
                  role="row"
                  aria-rowindex={row.index + 1}
                  className="absolute left-0 flex w-full"
                  style={{
                    top: 0,
                    transform: `translateY(${row.start + PADDING}px)`,
                    height: rowHeight,
                    paddingLeft: PADDING,
                    paddingRight: PADDING,
                    gap: GAP
                  }}
                >
                  {rowImages.map((image, col) => (
                    <div // NOSONAR: sizing wrapper that must stay out of the ARIA grid row/cell tree
                      key={image.id}
                      data-cell-id={image.id}
                      role="presentation"
                      style={{ width: colWidth, height: rowHeight }}
                    >
                      <GridItem
                        image={image}
                        visibleIds={visibleIds}
                        thumbSize={thumbSize}
                        reorderCollectionId={reorderCollectionId}
                        colIndex={col + 1}
                        tabbable={image.id === tabId}
                        onFocusCell={setFocusId}
                        isDesktop={isDesktop}
                      />
                    </div>
                  ))}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

function EmptyState({ hasImages, collectionEmpty }: Readonly<{ hasImages: boolean; collectionEmpty: boolean }>) {
  const t = useT()

  const openModal = useAppStore(s => s.ui.openModal)
  const resetFilter = useAppStore(s => s.catalog.resetFilter)
  let title = t("library.image-grid.get-started")
  if (collectionEmpty) title = t("library.image-grid.collection-empty")
  else if (hasImages) title = t("library.image-grid.no-match")
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center text-muted-foreground">
      <ImageOff aria-hidden className="size-10" />
      <p className="max-w-xs text-base font-medium text-foreground">{title}</p>
      {collectionEmpty && <p className="max-w-xs text-sm">{t("library.image-grid.collection-empty-hint")}</p>}
      {!collectionEmpty && hasImages && (
        <Button variant="outlined" size="regular" onClick={() => resetFilter()}>
          {t("library.filters-section.reset-filters")}
        </Button>
      )}
      {!hasImages && (
        <Button variant="flat" color="accent" size="regular" onClick={() => openModal("import")}>
          {t("common.import-photos")}
        </Button>
      )}
    </div>
  )
}
