import { RotateCcw } from "lucide-react"
import type { Flag, Rating } from "@/shared/entities/image-record"
import { COLOR_LABELS } from "@/shared/entities/image-record"
import { ColorLabelDot, RatingStars } from "@/shared/components/rating"
import { useAppStore } from "@/app/stores"
import { cn } from "@/shared/helpers/cn.helper"
import {
  Button,
  IconTooltip,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  ToggleGroup,
  ToggleGroupItem
} from "@/shared/components/ui"
import { DeleteRejectedButton } from "./DeleteRejectedButton"
import { hasSidebarFilters } from "./helpers/filters.helper"
import { SectionHeader } from "./parts"
import { useT } from "@/shared/i18n"

export function FiltersSection() {
  const t = useT()

  const filter = useAppStore(s => s.catalog.filter)
  const setFilter = useAppStore(s => s.catalog.setFilter)
  const resetFilter = useAppStore(s => s.catalog.resetFilter)

  return (
    <section className="flex flex-col gap-3">
      <SectionHeader
        title={t("library.filters-section.filters")}
        action={
          hasSidebarFilters(filter) && (
            <IconTooltip label={t("library.filters-section.reset-filters")}>
              <Button
                variant="ghost"
                size="icon"
                className="animate-fade-in h-5 w-5 pointer-coarse:size-11"
                aria-label={t("library.filters-section.reset-filters")}
                onClick={() => resetFilter()}
              >
                <RotateCcw aria-hidden className="size-3.5!" />
              </Button>
            </IconTooltip>
          )
        }
      />
      <div className="flex flex-col gap-3 px-3">
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">{t("library.filters-section.min-rating")}</span>
          <RatingStars rating={filter.minRating as Rating} size="sm" onChange={r => setFilter({ minRating: r })} />
        </div>

        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">{t("library.filters-section.labels")}</span>
          <div // NOSONAR: an inline row of toggle dots; <fieldset> brings its own border and padding
            className="flex items-center gap-1.5"
            role="group"
            aria-label={t("library.filters-section.filter-by-color-label")}
          >
            {COLOR_LABELS.map(label => {
              const active = filter.labels.includes(label)
              return (
                <button
                  key={label}
                  type="button"
                  aria-label={t("library.filters-section.filter-color", {
                    color: t(`metadata.color-label.${label}`)
                  })}
                  aria-pressed={active}
                  className={cn(
                    "flex h-6 w-6 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                    active ? "bg-surface-hover ring-1 ring-selection" : "hover:bg-surface-hover"
                  )}
                  onClick={() =>
                    setFilter({
                      labels: active ? filter.labels.filter(l => l !== label) : [...filter.labels, label]
                    })
                  }
                >
                  <ColorLabelDot label={label} size={10} />
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">{t("common.flag")}</span>
          <ToggleGroup
            type="multiple"
            size="sm"
            aria-label={t("library.filters-section.filter-by-flag")}
            value={filter.flags}
            onValueChange={v => setFilter({ flags: v as Flag[] })}
          >
            <ToggleGroupItem value="pick" aria-label={t("common.picked")} className="h-6 px-1.5 text-xs">
              {t("common.pick")}
            </ToggleGroupItem>
            <ToggleGroupItem value="none" aria-label={t("common.unflagged")} className="h-6 px-1.5 text-xs">
              {t("common.unflagged")}
            </ToggleGroupItem>
            <ToggleGroupItem value="reject" aria-label={t("common.rejected")} className="h-6 px-1.5 text-xs">
              {t("common.reject")}
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">{t("library.filters-section.file-type")}</span>
          <Select
            value={filter.fileType}
            onValueChange={v => setFilter({ fileType: v as "all" | "raw" | "non-raw" })}
          >
            <SelectTrigger aria-label={t("library.filters-section.file-type-filter")} className="h-7 w-28 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("library.filters-section.all")}</SelectItem>
              <SelectItem value="raw">{t("library.filters-section.raw")}</SelectItem>
              <SelectItem value="non-raw">{t("library.filters-section.non-raw")}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center justify-between">
          <Label htmlFor="hide-rejected" className="text-xs text-muted-foreground">
            {t("library.filters-section.hide-rejected")}
          </Label>
          <Switch
            id="hide-rejected"
            checked={filter.hideRejected}
            onCheckedChange={v => setFilter({ hideRejected: v })}
          />
        </div>

        <DeleteRejectedButton />
      </div>
    </section>
  )
}
