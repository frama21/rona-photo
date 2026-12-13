import { Fragment } from "react"
import { Kbd } from "../ui"
import { IS_MAC } from "./constants/shortcut-legend.constants"

/**
 * One key combination: keys joined by a dim plus.
 * @param keys - The keys pressed together.
 * @returns The keycaps.
 */
export function KeyCombo({ keys }: Readonly<{ keys: readonly string[] }>) {
  return (
    <span className="inline-flex items-center gap-1">
      {keys.map((k, i) => (
        <Fragment key={k}>
          {i > 0 && (
            <span aria-hidden="true" className="text-muted-foreground/60">
              +
            </span>
          )}
          <Kbd>{k === "Mod" ? (IS_MAC ? "⌘" : "Ctrl") : k}</Kbd>
        </Fragment>
      ))}
    </span>
  )
}
