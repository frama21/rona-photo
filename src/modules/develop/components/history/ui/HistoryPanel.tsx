/** Edit history panel for the active develop image (PRD FR-HIS-001/002). */

import { useShortcutKey } from "@/shared/components/shortcut-key"
import * as React from "react"
import { Redo2, Undo2 } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { renderSettingsPreview } from "@/shared/services/catalog"
import type { HistoryState } from "@/shared/entities/image-record"
import { Button, IconTooltip, Separator } from "@/shared/components/ui"
import { cn } from "@/shared/helpers/cn.helper"
import { SnapshotsList } from "./SnapshotsList"
import { useLocale, useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores/editor.store"
import { MAX_DISPLAYED } from "@/modules/develop/components/history/constants/history-panel.constant"
import { timeOf } from "@/modules/develop/components/history/helpers/history-panel.helper"

/**
 * The labelled edit history with undo/redo. `showSnapshots` appends the Snapshots list below (standalone use);
 * `headless` drops the titled header bar when the caller (e.g. an accordion trigger) already labels the section, so
 * only the undo/redo controls remain.
 */
export function HistoryPanel({
  showSnapshots = true,
  headless = false
}: { showSnapshots?: boolean; headless?: boolean } = {}): React.JSX.Element {
  const t = useT()
  const undoKey = useShortcutKey("undo")
  const redoKey = useShortcutKey("redo")
  const locale = useLocale()

  const editingId = useEditorStore(s => s.editingImageId)

  const img = useAppStore(s => s.catalog.images.find(i => i.id === editingId))
  const undo = useEditorStore(s => s.undo)
  const redo = useEditorStore(s => s.redo)
  const jumpToHistory = useEditorStore(s => s.jumpToHistory)

  // Hover-preview of any past state, rendered from that state's settings + masks.
  const [hovered, setHovered] = React.useState<HistoryState | null>(null)
  const [previewUrl, setPreviewUrl] = React.useState<string | null>(null)
  const previewCache = React.useRef(new Map<string, string>())

  React.useEffect(() => {
    if (!hovered || !img) {
      setPreviewUrl(null)
      return
    }
    const key = `history:${img.id}:${hovered.id}`
    const cached = previewCache.current.get(key)
    if (cached) {
      setPreviewUrl(cached)
      return
    }
    let cancelled = false
    const abort = new AbortController()
    setPreviewUrl(null)
    void renderSettingsPreview(img, hovered.settings, hovered.masks, undefined, abort.signal).then(url => {
      if (cancelled || !url) return
      previewCache.current.set(key, url)
      setPreviewUrl(url)
    })
    return () => {
      cancelled = true
      abort.abort()
    }
  }, [hovered, img])

  if (!img) {
    return <p className="px-2 py-2 text-xs text-muted-foreground">{t("history.history-panel.no-image-open-in")}</p>
  }

  const { history, historyIndex } = img
  // Newest first; display capped at 200 entries (stack itself is already capped).
  const displayed = history
    .map((entry, index) => ({ entry, index }))
    .slice(-MAX_DISPLAYED)
    .reverse()

  const canUndo = historyIndex >= 0
  const canRedo = historyIndex < history.length - 1

  return (
    <div className="flex flex-col">
      <div className={cn("flex items-center gap-1 px-2 py-1.5", !headless && "border-b border-panel-border")}>
        {headless ? (
          <span className="flex-1" />
        ) : (
          <span className="flex-1 text-xs font-semibold text-foreground">{t("common.history")}</span>
        )}
        <IconTooltip label={t("common.undo")} kbd={undoKey}>
          <Button
            variant="text"
            size="small"
            className="h-6 w-6 [&_svg]:size-3.5"
            label={t("common.undo")}
            disabled={!canUndo}
            onClick={undo}
            icon={<Undo2 aria-hidden="true" />}
          />
        </IconTooltip>
        <IconTooltip label={t("common.redo")} kbd={redoKey}>
          <Button
            variant="text"
            size="small"
            className="h-6 w-6 [&_svg]:size-3.5"
            label={t("common.redo")}
            disabled={!canRedo}
            onClick={redo}
            icon={<Redo2 aria-hidden="true" />}
          />
        </IconTooltip>
      </div>

      {/* Fixed-ratio box with the state name overlaid — height never changes on
          hover, so the list below cannot shift under the cursor. */}
      <div className="px-2 py-2">
        <div className="relative flex aspect-3/2 w-full items-center justify-center overflow-hidden rounded bg-black/40">
          {previewUrl ? (
            <img src={previewUrl} alt="" className="h-full w-full object-contain" draggable={false} />
          ) : (
            <span className="px-2 text-center text-xs text-muted-foreground">
              {hovered ? t("history.history-panel.rendering-preview") : t("history.history-panel.hover-state")}
            </span>
          )}
          {hovered && (
            <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-black/70 px-1.5 pb-1 pt-4 text-xs font-medium text-white">
              {hovered.label}
            </span>
          )}
        </div>
      </div>

      {/* Fixed-height, internally scrolling list keeps the column tidy however
          long the history grows (a heavy edit easily reaches the 200 cap). */}
      <ul className="max-h-64 overflow-y-auto py-1">
        {displayed.map(({ entry, index }) => (
          <li key={entry.id}>
            <button
              type="button"
              onClick={() => jumpToHistory(index)}
              onMouseEnter={() => setHovered(entry)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(entry)}
              onBlur={() => setHovered(null)}
              className={`flex min-h-11 w-full items-center gap-2 px-2 py-1 text-left transition-[background-color,scale] duration-(--dur-base) active:scale-[.99] md:min-h-6 ${
                index === historyIndex
                  ? "bg-surface-hover text-foreground"
                  : "text-foreground hover:bg-surface-hover"
              } focus-inset focus-visible:outline-none`}
            >
              <span className="min-w-0 flex-1 truncate text-xs">{entry.label}</span>
              <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                {timeOf(entry.at, locale)}
              </span>
            </button>
          </li>
        ))}
        <li>
          <button
            type="button"
            onClick={() => jumpToHistory(-1)}
            className={`flex min-h-11 w-full items-center px-2 py-1 text-left transition-[background-color,scale] duration-(--dur-base) active:scale-[.99] md:min-h-6 ${
              historyIndex === -1
                ? "bg-surface-hover text-foreground"
                : "text-muted-foreground hover:bg-surface-hover"
            } focus-inset focus-visible:outline-none`}
          >
            <span className="truncate text-xs">{t("history.history-panel.import")}</span>
          </button>
        </li>
      </ul>

      {showSnapshots && (
        <>
          <Separator />
          <SnapshotsList />
        </>
      )}
    </div>
  )
}
