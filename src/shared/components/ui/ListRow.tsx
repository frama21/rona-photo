import * as React from "react"
import { cn } from "@/shared/helpers"
import { hoverHandlers } from "./helpers"
import { ListRowActions } from "./ListRowActions"
import { ListRowMain } from "./ListRowMain"
import type { ListGroupProps, ListRowProps } from "./types"

/**
 * One row of a flat panel list (design system ListRow): presets, camera profiles, history steps, snapshots. Press =
 * use it; hover or focus tells the preview pane which one to show. Icon actions sit at the right: they appear on hover
 * or focus, and always on touch.
 */
export function ListRow({
  label,
  meta,
  twoLine = false,
  selected = false,
  muted = false,
  onSelect,
  onHover,
  actions,
  title
}: Readonly<ListRowProps>): React.JSX.Element {
  return (
    <li
      className={cn(
        "group flex min-h-7 items-center gap-1 rounded-sm pr-1 pointer-coarse:min-h-11",
        selected ? "bg-surface-3" : "hover:bg-surface-2"
      )}
      {...hoverHandlers(onHover)}
    >
      <ListRowMain
        label={label}
        meta={meta}
        twoLine={twoLine}
        selected={selected}
        muted={muted}
        onSelect={onSelect}
        title={title}
      />
      <ListRowActions actions={actions} />
    </li>
  )
}

/** A titled group of rows (a preset folder, "Built-in", "User presets"). */
export function ListGroup({ title, children }: Readonly<ListGroupProps>): React.JSX.Element {
  return (
    <fieldset aria-label={title} className="min-w-0 [&+&]:mt-2">
      {title && <p className="px-3 py-1 text-xs leading-4 font-medium text-fg-muted">{title}</p>}
      <ul className="flex flex-col py-1">{children}</ul>
    </fieldset>
  )
}
