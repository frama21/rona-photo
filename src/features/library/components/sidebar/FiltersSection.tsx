import { RotateCcw } from "lucide-react"
import type { Flag, Rating } from "@/core/entities/image-record"
import { ColorLabelDot, RatingStars } from "@/shared/components/rating"
import { useAppStore } from "@/app/stores"
import { cn } from "@/shared/helpers"
import {
  Button,
  IconTooltip,
  RAINBOW_RING,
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
import { hasSidebarFilters } from "./helpers"
import { SectionHeader } from "./Parts"
import { useT } from "@/shared/i18n"
import { FLAG_OPTIONS, LABEL_CHIPS } from "./constants"

export function FiltersSection() {
  const t = useT()

  const filter = useAppStore(s => s.catalog.filter)
  const setFilter = useAppStore(s => s.catalog.setFilter)
  const resetFilter = useAppStore(s => s.catalog.resetFilter)

  return (
    <section className="flex flex-col gap-2">
      <SectionHeader
        title={t("library.filters-section.filters")}
        action={
          hasSidebarFilters(filter) && (
            <IconTooltip label={t("library.filters-section.reset-filters")}>
              <Button
                variant="text"
                size="small"
                className="animate-fade-in size-6 pointer-coarse:size-11"
                label={t("library.filters-section.reset-filters")}
                onClick={() => resetFilter()}
                icon={<RotateCcw aria-hidden className="size-3.5!" />}
              />
            </IconTooltip>
          )
        }
      />
      <div className="flex flex-col gap-3 px-4">
        <div className="flex items-center justify-between">
          <span className="whitespace-nowrap text-xs text-muted-foreground">
            {t("library.filters-section.min-rating")}
          </span>
          <RatingStars rating={filter.minRating as Rating} size="sm" onChange={r => setFilter({ minRating: r })} />
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-muted-foreground">{t("library.filters-section.labels")}</span>
          <div // NOSONAR: an inline row of toggle dots; <fieldset> brings its own border and padding
            className="flex items-center justify-between"
            role="group"
            aria-label={t("library.filters-section.filter-by-color-label")}
          >
            {LABEL_CHIPS.map(label => {
              const active = filter.labels.includes(label)
              return (
                <button
                  key={label}
                  type="button"
                  aria-label={
                    label === "custom"
                      ? t("library.filters-section.filter-custom")
                      : t("library.filters-section.filter-color", { color: t(`metadata.color-label.${label}`) })
                  }
                  aria-pressed={active}
                  className={cn(
                    "relative flex size-6 items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                    // Keep the dot at 24px but give a finger a 44px target.
                    "pointer-coarse:after:absolute pointer-coarse:after:-inset-x-0.5 pointer-coarse:after:-inset-y-2.5 pointer-coarse:after:content-['']",
                    active ? "bg-surface-hover ring-1 ring-selection" : "hover:bg-surface-hover"
                  )}
                  onClick={() =>
                    setFilter({
                      labels: active ? filter.labels.filter(l => l !== label) : [...filter.labels, label]
                    })
                  }
                >
                  {label === "custom" ? (
                    <span aria-hidden className="relative size-3 [--ring:2px]">
                      <span className={RAINBOW_RING} />
                    </span>
                  ) : (
                    <ColorLabelDot label={label} size={10} />
                  )}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-muted-foreground">{t("common.flag")}</span>
          {/* Several flags can be on at once, so this stays a multi-select group, drawn like the segmented control. */}
          <ToggleGroup
            type="multiple"
            size="sm"
            className="w-full justify-stretch gap-0.5 rounded-md border border-border bg-surface-1 p-0.5"
            aria-label={t("library.filters-section.filter-by-flag")}
            value={filter.flags}
            onValueChange={v => setFilter({ flags: v as Flag[] })}
          >
            {FLAG_OPTIONS.map(o => (
              <ToggleGroupItem
                key={o.value}
                value={o.value}
                className="h-7 min-w-0 flex-auto truncate whitespace-nowrap px-1 text-xs pointer-coarse:h-11"
              >
                {t(o.labelKey)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">{t("library.filters-section.file-type")}</span>
          <Select
            value={filter.fileType}
            onValueChange={v => setFilter({ fileType: v as "all" | "raw" | "non-raw" })}
          >
            <SelectTrigger aria-label={t("library.filters-section.file-type-filter")} className="w-28">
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
      </div>
    </section>
  )
}
