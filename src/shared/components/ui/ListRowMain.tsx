import * as React from "react"
import { cn } from "@/shared/helpers"
import type { ListRowProps } from "./types"

/**
 * The pressable part of a list row: the label and, at the right or on a second line, the small meta note.
 * @param props - The row's label, meta, layout and selection state, plus `onSelect` and `title`.
 * @returns The row button.
 */
export function ListRowMain({
  label,
  meta,
  twoLine,
  selected,
  muted,
  onSelect,
  title
}: Readonly<
  Pick<ListRowProps, "label" | "meta" | "twoLine" | "selected" | "muted" | "onSelect" | "title">
>): React.JSX.Element {
  return (
    <button
      type="button"
      aria-current={selected ? "true" : undefined}
      title={title}
      onClick={onSelect}
      className={cn(
        "flex min-h-7 min-w-0 flex-1 gap-2 rounded-[inherit] pr-2 pl-3 text-left text-[13px] leading-[18px] focus-inset focus-visible:outline-none pointer-coarse:min-h-11",
        twoLine ? "flex-col items-start justify-center py-1" : "items-center",
        muted && !selected ? "text-fg-muted" : "text-foreground",
        selected && "font-medium"
      )}
    >
      <span className="block max-w-full min-w-0 truncate">{label}</span>
      {meta && (
        <span
          className={cn("shrink-0 text-xs leading-4 tabular-nums text-fg-muted", twoLine && "max-w-full truncate")}
        >
          {meta}
        </span>
      )}
    </button>
  )
}
