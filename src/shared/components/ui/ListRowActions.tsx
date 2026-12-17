import * as React from "react"
import { cn } from "@/shared/helpers"
import { Button } from "./Button"
import { IconTooltip } from "./Tooltip"
import type { ListRowProps } from "./types"

/**
 * The icon actions at the right of a list row: hidden until hover or focus, always shown on touch.
 * @param props - The row's actions (delete, restore).
 * @returns The action buttons, or nothing when the row has none.
 */
export function ListRowActions({ actions }: Readonly<Pick<ListRowProps, "actions">>): React.JSX.Element | null {
  if (!actions || actions.length === 0) return null
  return (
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
  )
}
