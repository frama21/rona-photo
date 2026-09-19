import { X } from "lucide-react"
import type { Flag, Rating } from "@engine/domain/image-record"
import { COLOR_LABELS } from "@engine/domain/image-record"
import { ColorLabelDot, RatingStars } from "@features/metadata"
import { useAppStore } from "@shared/store"
import { cn } from "@shared/lib/cn"
import {
  Button,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  ToggleGroup,
  ToggleGroupItem
} from "@shared/ui"
import { DeleteRejectedButton } from "./DeleteRejectedButton"
import { SectionHeader } from "./parts"

export function FiltersSection() {
  const filter = useAppStore(s => s.catalog.filter)
  const setFilter = useAppStore(s => s.catalog.setFilter)
  const resetFilter = useAppStore(s => s.catalog.resetFilter)

  return (
    <section className="flex flex-col gap-3 px-3">
      <SectionHeader title="Filters" />
      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">Min rating</span>
        <RatingStars rating={filter.minRating as Rating} size="sm" onChange={r => setFilter({ minRating: r })} />
      </div>

      <div className="flex items-center justify-between">
        <span className="text-xs text-muted-foreground">Labels</span>
        <div className="flex items-center gap-1.5" role="group" aria-label="Filter by color label">
          {COLOR_LABELS.map(label => {
            const active = filter.labels.includes(label)
            return (
              <button
                key={label}
                type="button"
                aria-label={`Filter ${label} label`}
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
        <span className="text-xs text-muted-foreground">Flag</span>
        <ToggleGroup
          type="multiple"
          size="sm"
          aria-label="Filter by flag"
          value={filter.flags}
          onValueChange={v => setFilter({ flags: v as Flag[] })}
        >
          <ToggleGroupItem value="pick" aria-label="Picked" className="h-6 px-1.5 text-xs">
            Pick
          </ToggleGroupItem>
          <ToggleGroupItem value="none" aria-label="Unflagged" className="h-6 px-1.5 text-xs">
            Unflagged
          </ToggleGroupItem>
          <ToggleGroupItem value="reject" aria-label="Rejected" className="h-6 px-1.5 text-xs">
            Reject
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">File type</span>
        <Select
          value={filter.fileType}
          onValueChange={v => setFilter({ fileType: v as "all" | "raw" | "non-raw" })}
        >
          <SelectTrigger aria-label="File type filter" className="h-7 w-28 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            <SelectItem value="raw">RAW</SelectItem>
            <SelectItem value="non-raw">Non-RAW</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex items-center justify-between">
        <Label htmlFor="hide-rejected" className="text-xs text-muted-foreground">
          Hide rejected
        </Label>
        <Switch
          id="hide-rejected"
          checked={filter.hideRejected}
          onCheckedChange={v => setFilter({ hideRejected: v })}
        />
      </div>

      <DeleteRejectedButton />

      <Button variant="ghost" size="sm" className="self-start" onClick={() => resetFilter()}>
        <X aria-hidden className="size-3!" />
        Reset filters
      </Button>
    </section>
  )
}
