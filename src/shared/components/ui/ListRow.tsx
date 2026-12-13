import * as React from "react"
import { cn } from "@/shared/helpers/cn.helpers"
import { Button } from "./Button"
import { IconTooltip } from "./Tooltip"
import type { ListGroupProps, ListRowProps } from "./types/list-row.types"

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
      onMouseEnter={onHover ? () => onHover(true) : undefined}
      onMouseLeave={onHover ? () => onHover(false) : undefined}
      onFocus={onHover ? () => onHover(true) : undefined}
      onBlur={onHover ? () => onHover(false) : undefined}
    >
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
            className={cn(
              "shrink-0 text-xs leading-4 tabular-nums text-fg-muted",
              twoLine && "max-w-full truncate"
            )}
          >
            {meta}
          </span>
        )}
      </button>
      {actions && actions.length > 0 && (
        <span className="inline-flex shrink-0 gap-0.5 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
          {actions.map(a => (
            <IconTooltip key={a.label} label={a.label}>
              <Button
                variant="text"
                size="small"
                className={cn(
                  "h-6 w-6 pointer-coarse:h-11 pointer-coarse:w-11 [&_svg]:size-3.5",
                  a.danger && "text-status-error hover:text-status-error"
                )}
                label={a.label}
                onClick={a.onClick}
                icon={a.icon}
              />
            </IconTooltip>
          ))}
        </span>
      )}
    </li>
  )
}

/** A titled group of rows (a preset folder, "Built-in", "User presets"). */
export function ListGroup({ title, children }: Readonly<ListGroupProps>): React.JSX.Element {
  return (
    <div role="group" aria-label={title} className="[&+&]:mt-2">
      {title && <p className="px-3 py-1 text-xs leading-4 font-medium text-fg-muted">{title}</p>}
      <ul className="flex flex-col py-1">{children}</ul>
    </div>
  )
}
