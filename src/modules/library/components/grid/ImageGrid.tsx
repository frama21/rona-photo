import { useShortcutKey } from "@/shared/components/shortcut-key"
import { PanelToggle } from "@/shared/components/panel-toggle/PanelToggle"
import { useEffect, useMemo, useRef, useState } from "react"
import { DESKTOP_QUERY } from "@/app/config/breakpoints.config"
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Columns2, ImageOff, LayoutGrid, PanelLeft } from "lucide-react"
import { useAppStore, type SortField } from "@/app/stores"
import { visibleImages } from "@/shared/services/catalog"
import {
  Button,
  Select,
  Slider,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  ToggleGroup,
  ToggleGroupItem,
  IconTooltip
} from "@/shared/components/ui"
import { computeGridLayout, gridNavigate } from "@/shared/helpers/virtual-grid.helper"
import { useVirtualRange } from "@/shared/hooks/use-virtual-range.hook"
import { useGridChangeAnimation } from "../../hooks/use-grid-change-animation.hook"
import { GridItem } from "./GridItem"
import { SearchField } from "./SearchField"
import { announce } from "@/shared/components/a11y"
import { useT } from "@/shared/i18n"
import { useLibraryUiStore } from "../../stores/library-ui.store"
import {
  TARGET_CELL_WIDTH,
  MOBILE_CELL_WIDTH,
  MOBILE_BREAKPOINT,
  THUMB_SIZES,
  GAP,
  PADDING,
  META_STRIP,
  SELECTION_BAR_SPACE,
  SORT_OPTIONS,
  MOBILE_SORT_OPTIONS
} from "./constants/image-grid.constant"

/** Virtualized library grid with toolbar (UID §6.2, PRD FR-CAT-004). */
export function ImageGrid() {
  const t = useT()
  const gridKey = useShortcutKey("gridView")

  const images = useAppStore(s => s.catalog.images)
  const filter = useAppStore(s => s.catalog.filter)
  const sort = useAppStore(s => s.catalog.sort)
  const collections = useAppStore(s => s.catalog.collections)
  const smartCollections = useAppStore(s => s.catalog.smartCollections)
  const thumbSize = useAppStore(s => s.catalog.gridThumbSize)
  const view = useAppStore(s => s.catalog.view)
  const selectedCount = useAppStore(s => s.catalog.selectedImageIds.length)
  const setSort = useAppStore(s => s.catalog.setSort)
  const setView = useAppStore(s => s.catalog.setView)
  const setGridThumbSize = useAppStore(s => s.catalog.setGridThumbSize)
  const librarySelectionMode = useLibraryUiStore(s => s.selectionMode)
  const setLibrarySelectionMode = useLibraryUiStore(s => s.setSelectionMode)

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

  const canCompare = selectedCount >= 2 && selectedCount <= 4

  // Manual ordering (drag-to-reorder) is offered only inside a real collection.
  const inCollection = !!filter.collectionId
  let sortOptions = SORT_OPTIONS
  if (!isDesktop) sortOptions = MOBILE_SORT_OPTIONS
  else if (inCollection)
    sortOptions = [...SORT_OPTIONS, { value: "custom" as SortField, labelKey: "common.custom" as const }]
  const reorderCollectionId = sort.field === "custom" && filter.collectionId ? filter.collectionId : null

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {/* Toolbar strip — the thumbnail-size control (a power feature) drops off
          on the smallest screens so the essential sort/selection/view controls
          never overflow. */}
      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-panel-border bg-toolbar px-2 sm:px-3 pointer-coarse:h-12 pointer-coarse:gap-1">
        <IconTooltip label={t("library.image-grid.open-catalog")}>
          <Button
            variant="text"
            size="small"
            className="size-7 shrink-0 pointer-coarse:size-11 md:hidden"
            label={t("library.image-grid.open-catalog")}
            onClick={() => useLibraryUiStore.getState().setMobileSidebarOpen(true)}
            icon={<PanelLeft aria-hidden className="size-4!" />}
          />
        </IconTooltip>
        <div className="hidden w-24 items-center md:flex">
          <Slider
            aria-label={t("library.image-grid.thumbnail-size")}
            min={0}
            max={2}
            step={1}
            value={[THUMB_SIZES.indexOf(thumbSize)]}
            valueText={v => THUMB_SIZES[v] ?? thumbSize}
            onValueChange={([v]) => setGridThumbSize(THUMB_SIZES[v] ?? "medium")}
          />
        </div>

        <Select value={sort.field} onValueChange={v => setSort({ field: v as SortField })}>
          {/* Borderless, like the other toolbar controls: a boxed field looked out of place in the strip. */}
          <SelectTrigger
            aria-label={t("library.image-grid.sort-by")}
            className="h-7 w-auto gap-1 border-transparent bg-transparent px-2 text-xs hover:bg-surface-hover pointer-coarse:h-11 pointer-coarse:text-sm"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {sortOptions.map(o => (
              <SelectItem key={o.value} value={o.value}>
                {t(o.labelKey)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <IconTooltip
          label={
            sort.direction === "asc"
              ? t("library.image-grid.sort-ascending")
              : t("library.image-grid.sort-descending")
          }
        >
          <Button
            variant="text"
            size="small"
            className="size-7 pointer-coarse:size-11"
            label={
              sort.direction === "asc"
                ? t("library.image-grid.sort-ascending")
                : t("library.image-grid.sort-descending")
            }
            onClick={() => setSort({ direction: sort.direction === "asc" ? "desc" : "asc" })}
            icon={
              sort.direction === "asc" ? (
                <ArrowUpNarrowWide aria-hidden className="size-3.5!" />
              ) : (
                <ArrowDownWideNarrow aria-hidden className="size-3.5!" />
              )
            }
          />
        </IconTooltip>

        <SearchField />
        <div className="flex-1" />

        {selectedCount > 0 && (
          <div className="contents">
            <span className="whitespace-nowrap text-xs text-muted-foreground">
              {selectedCount}
              <span className="hidden sm:inline"> {t("library.image-grid.selected")}</span>
            </span>
            <Button
              variant="text"
              size="small"
              // Phones have Cancel for this: two buttons would not fit the strip.
              className="h-7 max-md:hidden"
              onClick={() => useAppStore.getState().catalog.clearSelection()}
            >
              {t("library.image-grid.clear")}
            </Button>
          </div>
        )}

        <div className="hidden md:block">
          <ToggleGroup
            type="single"
            size="sm"
            aria-label={t("library.image-grid.view-mode")}
            value={view === "compare" ? "compare" : "grid"}
            onValueChange={v => {
              if (v === "grid" || v === "compare") setView(v)
            }}
          >
            <IconTooltip label={t("library.image-grid.grid-view")} kbd={gridKey}>
              <ToggleGroupItem value="grid" aria-label={t("library.image-grid.grid-view")} className="size-7 p-0">
                <LayoutGrid aria-hidden className="h-3.5 w-3.5" />
              </ToggleGroupItem>
            </IconTooltip>
            <IconTooltip label={t("library.image-grid.compare-view-select-2")}>
              <ToggleGroupItem
                value="compare"
                aria-label={t("library.image-grid.compare-view-select-2")}
                disabled={!canCompare}
                className="size-7 p-0"
              >
                <Columns2 aria-hidden className="h-3.5 w-3.5" />
              </ToggleGroupItem>
            </IconTooltip>
          </ToggleGroup>
        </div>
        {/* 1024–1079 px: the metadata panel is hidden and floats over the grid from here. */}
        <PanelToggle />
        <Button
          variant="text"
          size="small"
          className="h-7 pointer-coarse:h-11 md:hidden"
          onClick={() => {
            const next = !librarySelectionMode
            setLibrarySelectionMode(next)
            if (!next) useAppStore.getState().catalog.clearSelection()
          }}
        >
          {librarySelectionMode ? t("common.cancel") : t("library.image-grid.select")}
        </Button>
      </div>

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
