/** The canvas toolbar (design guide, CanvasToolbar): one pill at the bottom right of the canvas, UID §7.2. */

import { useShortcutKey } from "@/shared/components/shortcut-key"
import { useAppStore } from "@/app/stores"
import { cn } from "@/shared/helpers/cn.helpers"
import { Maximize, Minus, Plus, SplitSquareHorizontal } from "lucide-react"
import { PanelToggle } from "@/shared/components/PanelToggle/PanelToggle"
import { Button, IconTooltip, Toggle } from "@/shared/components/ui"
import { useEditorStore } from "@/features/develop/stores/editor.store"
import { useT } from "@/shared/i18n"
import type { ZoomControlsProps } from "@/features/develop/components/viewer/types/zoom-controls.types"
import { zoomTo } from "@/features/develop/components/viewer/helpers/zoom-controls.helpers"

export function ZoomControls({ displayScale }: Readonly<ZoomControlsProps>) {
  const t = useT()
  const floating = useAppStore(s => s.ui.rightPanelFloating)
  const zoomOutKey = useShortcutKey("zoomOut")
  const beforeAfterKey = useShortcutKey("beforeAfter")
  const beforeAfter = useEditorStore(s => s.beforeAfter)
  const setBeforeAfter = useEditorStore(s => s.setBeforeAfter)
  const zoomFitKey = useShortcutKey("zoomFit")
  const zoomInKey = useShortcutKey("zoomIn")

  return (
    <div
      className={cn(
        "absolute bottom-3 right-3 z-(--z-panel) flex h-10 items-center gap-1 rounded-lg border border-border bg-surface-2 p-1 shadow-e1",
        // The floating panel covers the right edge: the toolbar (with its toggle) stays in the visible canvas.
        floating && "md:right-[calc(17.5rem+0.75rem)] wide:right-3"
      )}
    >
      {/* Before/after: the edit screen only, and only where there is no touch-and-hold preview of the original. */}
      <IconTooltip label={t("shell.top-navbar.before-after-2")} kbd={beforeAfterKey} side="top">
        <Toggle
          aria-label={t("shell.top-navbar.before-after")}
          pressed={beforeAfter}
          onPressedChange={setBeforeAfter}
          className="hidden size-8 p-0 md:inline-flex"
        >
          <SplitSquareHorizontal aria-hidden="true" />
        </Toggle>
      </IconTooltip>
      <span aria-hidden="true" className="mx-1 hidden h-5 w-px bg-border md:block" />
      <IconTooltip label={t("develop.zoom-controls.zoom-out")} kbd={zoomOutKey} side="top">
        <Button
          variant="text"
          size="small"
          label={t("develop.zoom-controls.zoom-out")}
          onClick={() => zoomTo(displayScale / 1.25)}
          icon={<Minus aria-hidden="true" />}
        />
      </IconTooltip>
      <IconTooltip label={t("develop.zoom-controls.zoom-to-100")} side="top">
        <Button
          variant="text"
          size="small"
          className="w-11 px-0 text-xs tabular-nums"
          // The shown percentage stays in the name (WCAG 2.5.3 label in name).
          aria-label={t("develop.zoom-controls.zoom-to-100-at", { percent: Math.round(displayScale * 100) })}
          onClick={() => zoomTo(1)}
        >
          {Math.round(displayScale * 100)}%
        </Button>
      </IconTooltip>
      <IconTooltip label={t("develop.zoom-controls.zoom-in")} kbd={zoomInKey} side="top">
        <Button
          variant="text"
          size="small"
          label={t("develop.zoom-controls.zoom-in")}
          onClick={() => zoomTo(displayScale * 1.25)}
          icon={<Plus aria-hidden="true" />}
        />
      </IconTooltip>
      <IconTooltip label={t("develop.zoom-controls.fit-to-screen")} kbd={zoomFitKey} side="top">
        <Button
          variant="text"
          size="small"
          label={t("develop.zoom-controls.fit-to-screen")}
          onClick={() => zoomTo(0)}
          icon={<Maximize aria-hidden="true" />}
        />
      </IconTooltip>
      {/* 1024–1079 px: the right panel is hidden and floats from here. */}
      <PanelToggle className="hidden items-center md:inline-flex wide:hidden" />
    </div>
  )
}
