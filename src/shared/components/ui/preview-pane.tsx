import * as React from "react"
import type { PreviewPaneProps } from "./types/preview-pane.types"

/** The 3:2 preview above a hover list (design system PreviewPane): presets, profiles, history, snapshots. */
export function PreviewPane({ url, message, caption }: Readonly<PreviewPaneProps>): React.JSX.Element {
  return (
    <div className="flex flex-col gap-1 border-b border-panel-border p-2">
      <div
        className="flex aspect-3/2 w-full items-center justify-center overflow-hidden rounded-md bg-canvas"
        aria-live="polite"
      >
        {url ? (
          <img src={url} alt="" className="h-full w-full object-contain" draggable={false} />
        ) : (
          <span className="px-3 text-center text-xs leading-4 text-fg-muted">{message}</span>
        )}
      </div>
      {/* Reserved line: the list below never shifts when a name appears. */}
      <p className="h-4 truncate text-xs leading-4 font-medium text-foreground">{caption}</p>
    </div>
  )
}
