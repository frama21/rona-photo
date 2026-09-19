import { useEffect, useMemo, useRef, useState } from "react"
import { useVirtualizer } from "@tanstack/react-virtual"
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Columns2,
  Grid2x2,
  Grid3x3,
  ImageOff,
  LayoutGrid,
  Square
} from "lucide-react"
import { useAppStore, type SortField, type ThumbSizeSetting } from "@shared/store"
import { visibleImages } from "@features/catalog"
import {
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  ToggleGroup,
  ToggleGroupItem
} from "@shared/ui"
import { GridItem } from "./GridItem"

const TARGET_CELL_WIDTH: Record<ThumbSizeSetting, number> = {
  small: 160,
  medium: 220,
  large: 300
}

/**
 * On phones the desktop target widths would leave one giant cell; scale them
 * down so a narrow screen still shows a real 2–3 column grid.
 */
const MOBILE_CELL_WIDTH: Record<ThumbSizeSetting, number> = {
  small: 100,
  medium: 130,
  large: 175
}
const MOBILE_BREAKPOINT = 640

const GAP = 8
const PADDING = 8
const META_STRIP = 28

const SORT_OPTIONS: { value: SortField; label: string }[] = [
  { value: "captureDate", label: "Capture Date" },
  { value: "importDate", label: "Import Date" },
  { value: "fileName", label: "File Name" },
  { value: "rating", label: "Rating" },
  { value: "editTime", label: "Edit Time" }
]

/** Virtualized library grid with toolbar (UID §6.2, PRD FR-CAT-004). */
export function ImageGrid() {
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

  const visible = useMemo(
    () => visibleImages(images, filter, sort, collections, smartCollections),
    [images, filter, sort, collections, smartCollections]
  )
  const visibleIds = useMemo(() => visible.map(img => img.id), [visible])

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

  const usable = Math.max(0, width - PADDING * 2)
  const cellTarget =
    width > 0 && width < MOBILE_BREAKPOINT ? MOBILE_CELL_WIDTH[thumbSize] : TARGET_CELL_WIDTH[thumbSize]
  const columns = Math.max(2, Math.floor(usable / cellTarget))
  const colWidth = columns > 0 ? (usable - GAP * (columns - 1)) / columns : 0
  const rowHeight = colWidth + META_STRIP
  const rowCount = Math.ceil(visible.length / columns)

  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => parentRef.current,
    estimateSize: () => rowHeight + GAP,
    overscan: 4
  })

  useEffect(() => {
    virtualizer.measure()
  }, [rowHeight, virtualizer])

  const canCompare = selectedCount >= 2 && selectedCount <= 4

  // Manual ordering (drag-to-reorder) is offered only inside a real collection.
  const inCollection = !!filter.collectionId
  const sortOptions = inCollection
    ? [...SORT_OPTIONS, { value: "custom" as SortField, label: "Custom" }]
    : SORT_OPTIONS
  const reorderCollectionId = sort.field === "custom" && filter.collectionId ? filter.collectionId : null

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      {/* Toolbar strip — the thumbnail-size control (a power feature) drops off
          on the smallest screens so the essential sort/selection/view controls
          never overflow. */}
      <div className="flex h-9 shrink-0 items-center gap-2 border-b border-panel-border bg-toolbar px-2 sm:px-3">
        <ToggleGroup
          type="single"
          size="sm"
          aria-label="Thumbnail size"
          className="hidden sm:flex"
          value={thumbSize}
          onValueChange={v => {
            if (v) setGridThumbSize(v as ThumbSizeSetting)
          }}
        >
          <ToggleGroupItem value="small" aria-label="Small thumbnails" className="h-6 w-6 p-0">
            <Grid3x3 aria-hidden className="h-3.5 w-3.5" />
          </ToggleGroupItem>
          <ToggleGroupItem value="medium" aria-label="Medium thumbnails" className="h-6 w-6 p-0">
            <Grid2x2 aria-hidden className="h-3.5 w-3.5" />
          </ToggleGroupItem>
          <ToggleGroupItem value="large" aria-label="Large thumbnails" className="h-6 w-6 p-0">
            <Square aria-hidden className="h-3.5 w-3.5" />
          </ToggleGroupItem>
        </ToggleGroup>

        <Select value={sort.field} onValueChange={v => setSort({ field: v as SortField })}>
          <SelectTrigger aria-label="Sort by" className="h-6 w-28 text-xs sm:w-32">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {sortOptions.map(o => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6"
          aria-label={sort.direction === "asc" ? "Sort ascending" : "Sort descending"}
          onClick={() => setSort({ direction: sort.direction === "asc" ? "desc" : "asc" })}
        >
          {sort.direction === "asc" ? (
            <ArrowUpNarrowWide aria-hidden className="size-3.5!" />
          ) : (
            <ArrowDownWideNarrow aria-hidden className="size-3.5!" />
          )}
        </Button>

        <div className="flex-1" />

        {selectedCount > 0 && (
          <>
            <span className="whitespace-nowrap text-xs text-muted-foreground">
              {selectedCount}
              <span className="hidden sm:inline"> selected</span>
            </span>
            <Button
              variant="ghost"
              size="sm"
              className="h-6"
              onClick={() => useAppStore.getState().catalog.clearSelection()}
            >
              Clear
            </Button>
          </>
        )}

        <ToggleGroup
          type="single"
          size="sm"
          aria-label="View mode"
          value={view === "compare" ? "compare" : "grid"}
          onValueChange={v => {
            if (v === "grid" || v === "compare") setView(v)
          }}
        >
          <ToggleGroupItem value="grid" aria-label="Grid view" className="h-6 w-6 p-0">
            <LayoutGrid aria-hidden className="h-3.5 w-3.5" />
          </ToggleGroupItem>
          <ToggleGroupItem
            value="compare"
            aria-label="Compare view (select 2–4 photos)"
            disabled={!canCompare}
            className="h-6 w-6 p-0"
          >
            <Columns2 aria-hidden className="h-3.5 w-3.5" />
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      {/* Grid body */}
      <div ref={parentRef} className="min-h-0 flex-1 overflow-y-auto bg-canvas">
        {visible.length === 0 ? (
          <EmptyState hasImages={images.length > 0} />
        ) : (
          <div
            role="listbox"
            aria-label="Photo grid"
            aria-multiselectable="true"
            className="relative w-full"
            style={{ height: virtualizer.getTotalSize() + PADDING * 2 }}
          >
            {virtualizer.getVirtualItems().map(row => {
              const start = row.index * columns
              const rowImages = visible.slice(start, start + columns)
              return (
                <div
                  key={row.key}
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
                  {rowImages.map(image => (
                    <div key={image.id} style={{ width: colWidth, height: rowHeight }}>
                      <GridItem
                        image={image}
                        visibleIds={visibleIds}
                        thumbSize={thumbSize}
                        reorderCollectionId={reorderCollectionId}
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

function EmptyState({ hasImages }: { hasImages: boolean }) {
  const setImportDialogOpen = useAppStore(s => s.ui.setImportDialogOpen)
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 text-muted-foreground">
      <ImageOff aria-hidden className="h-10 w-10" />
      <p className="text-sm">{hasImages ? "No photos match" : "Import photos to get started"}</p>
      {!hasImages && <Button onClick={() => setImportDialogOpen(true)}>Import Photos</Button>}
    </div>
  )
}
