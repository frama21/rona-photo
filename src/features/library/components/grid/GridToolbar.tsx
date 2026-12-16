/**
 * Toolbar strip — the thumbnail-size control (a power feature) drops off
 * on the smallest screens so the essential sort/selection/view controls
 * never overflow.
 */
import { useShortcutKey } from "@/shared/components/shortcut-key"
import { PanelToggle } from "@/shared/components/PanelToggle"
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Columns2, LayoutGrid, PanelLeft } from "lucide-react"
import { useAppStore, type SortField } from "@/app/stores"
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
import { useT } from "@/shared/i18n"
import { useLibraryUiStore } from "../../stores"
import { SearchField } from "./SearchField"
import { MOBILE_SORT_OPTIONS, SORT_OPTIONS, THUMB_SIZES } from "./constants"

export function GridToolbar({ isDesktop }: Readonly<{ isDesktop: boolean }>) {
  const t = useT()
  const gridKey = useShortcutKey("gridView")

  const sort = useAppStore(s => s.catalog.sort)
  const collectionId = useAppStore(s => s.catalog.filter.collectionId)
  const thumbSize = useAppStore(s => s.catalog.gridThumbSize)
  const view = useAppStore(s => s.catalog.view)
  const selectedCount = useAppStore(s => s.catalog.selectedImageIds.length)
  const setSort = useAppStore(s => s.catalog.setSort)
  const setView = useAppStore(s => s.catalog.setView)
  const setGridThumbSize = useAppStore(s => s.catalog.setGridThumbSize)
  const librarySelectionMode = useLibraryUiStore(s => s.selectionMode)
  const setLibrarySelectionMode = useLibraryUiStore(s => s.setSelectionMode)

  const canCompare = selectedCount >= 2 && selectedCount <= 4

  // Manual ordering (drag-to-reorder) is offered only inside a real collection.
  const inCollection = !!collectionId
  let sortOptions = SORT_OPTIONS
  if (!isDesktop) sortOptions = MOBILE_SORT_OPTIONS
  else if (inCollection)
    sortOptions = [...SORT_OPTIONS, { value: "custom" as SortField, labelKey: "common.custom" as const }]

  return (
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
  )
}
