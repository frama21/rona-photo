/** Edit history panel for the active develop image (PRD FR-HIS-001/002). */

import { useShortcutKey } from "@/shared/components/shortcut-key"
import * as React from "react"
import { Redo2, Undo2 } from "lucide-react"
import { renderSettingsPreview } from "@/shared/services/catalog"
import type { HistoryState } from "@/shared/entities/image-record"
import { Button, IconTooltip, ListRow, PreviewPane, Separator } from "@/shared/components/ui"
import { cn } from "@/shared/helpers/cn.helper"
import { FloatingPreview } from "../../presets/ui/HoverPreview"
import { historyLabelText } from "@/modules/develop/helpers/history-label.helper"
import { SnapshotsList } from "./SnapshotsList"
import { useLocale, useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores/editor.store"
import { MAX_DISPLAYED } from "@/modules/develop/components/history/constants/history-panel.constant"
import { timeOf } from "@/modules/develop/components/history/helpers/history-panel.helper"
import { useEditingImage } from "@/modules/develop/hooks/use-editing-image.hook"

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

  const img = useEditingImage() ?? undefined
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

      <FloatingPreview active={hovered !== null}>
        <PreviewPane
          url={previewUrl}
          message={t("history.history-panel.rendering-preview")}
          caption={hovered ? historyLabelText(t, hovered.label) : undefined}
        />
      </FloatingPreview>

      {/* Fixed-height, internally scrolling list keeps the column tidy however
          long the history grows (a heavy edit easily reaches the 200 cap). */}
      <ul className="max-h-64 overflow-y-auto py-1">
        {displayed.map(({ entry, index }) => (
          <ListRow
            key={entry.id}
            label={historyLabelText(t, entry.label)}
            meta={timeOf(entry.at, locale)}
            selected={index === historyIndex}
            onSelect={() => jumpToHistory(index)}
            onHover={on => setHovered(on ? entry : null)}
          />
        ))}
        <ListRow
          label={t("history.history-panel.import")}
          selected={historyIndex === -1}
          muted
          onSelect={() => jumpToHistory(-1)}
        />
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
