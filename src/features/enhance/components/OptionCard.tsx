import { cn } from "@/shared/helpers/cn.helpers"
import type { OptionCardProps } from "../types/enhance.types"

/** One enhancement choice (denoise or super-resolution) as a pressable card. */
export function OptionCard({ selected, icon, title, desc, note, onSelect }: Readonly<OptionCardProps>) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "flex flex-col gap-1 rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        selected
          ? "border-selection bg-selection/10 ring-1 ring-selection"
          : "border-panel-border hover:bg-surface-hover"
      )}
    >
      <span className="flex items-center gap-2 text-sm font-medium text-foreground">
        {icon}
        {title}
      </span>
      <span className="text-xs text-muted-foreground">{desc}</span>
      {note ? <span className="text-xs italic text-status-warning">{note}</span> : null}
    </button>
  )
}
