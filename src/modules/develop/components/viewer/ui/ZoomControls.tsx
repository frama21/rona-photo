/** Floating zoom controls, bottom-right of the viewer (UID §7.2). */

import { useShortcutKey } from "@/shared/components/shortcut-key"
import { useAppStore } from "@/app/stores"
import { cn } from "@/shared/helpers/cn.helper"
import { Maximize, Minus, Plus, SplitSquareHorizontal } from "lucide-react"
import { PanelToggle } from "@/shared/components/panel-toggle/PanelToggle"
import { Button, IconTooltip, Toggle } from "@/shared/components/ui"
import { useEditorStore } from "@/modules/develop/stores/editor.store"
import { useT } from "@/shared/i18n"
import type { ZoomControlsProps } from "@/modules/develop/components/viewer/types/zoom-controls.types"
import { zoomTo } from "@/modules/develop/components/viewer/helpers/zoom-controls.helper"

export function ZoomControls({ displayScale, isFit }: Readonly<ZoomControlsProps>) {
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
        "absolute bottom-3 right-3 z-(--z-panel) flex items-center gap-1 rounded-md border border-panel-border bg-toolbar px-2 py-1",
        // The floating panel covers the right edge: the toolbar (with its toggle) stays in the visible canvas.
        floating && "md:right-[calc(17.5rem+0.75rem)] wide:right-3"
      )}
    >
      <PanelToggle />
      <IconTooltip label={t("shell.top-navbar.before-after-2")} kbd={beforeAfterKey} side="top">
        <Toggle
          aria-label={t("shell.top-navbar.before-after")}
          pressed={beforeAfter}
          onPressedChange={setBeforeAfter}
          className="hidden size-7 p-0 md:inline-flex"
        >
          <SplitSquareHorizontal aria-hidden="true" />
        </Toggle>
      </IconTooltip>
      <IconTooltip label={t("develop.zoom-controls.zoom-out")} kbd={zoomOutKey} side="top">
        <Button
          variant="text"
          size="small"
          className="h-7 w-7"
          label={t("develop.zoom-controls.zoom-out")}
          onClick={() => zoomTo(displayScale / 1.25)}
          icon={<Minus aria-hidden="true" />}
        />
      </IconTooltip>
      <IconTooltip label={t("develop.zoom-controls.fit-to-screen")} kbd={zoomFitKey} side="top">
        <Button
          variant="text"
          size="small"
          className="h-7 w-7"
          label={t("develop.zoom-controls.fit-to-screen")}
          onClick={() => zoomTo(0)}
          icon={<Maximize aria-hidden="true" />}
        />
      </IconTooltip>
      <IconTooltip label={t("develop.zoom-controls.zoom-to-100")} side="top">
        <Button
          variant="text"
          size="small"
          className="h-7 px-1.5 font-mono text-xs"
          aria-label={t("develop.zoom-controls.zoom-to-100")}
          onClick={() => zoomTo(1)}
        >
          1:1
        </Button>
      </IconTooltip>
      <IconTooltip label={t("develop.zoom-controls.zoom-in")} kbd={zoomInKey} side="top">
        <Button
          variant="text"
          size="small"
          className="h-7 w-7"
          label={t("develop.zoom-controls.zoom-in")}
          onClick={() => zoomTo(displayScale * 1.25)}
          icon={<Plus aria-hidden="true" />}
        />
      </IconTooltip>
      <span className="min-w-10 text-right font-mono text-xs text-muted-foreground">
        {isFit ? t("develop.zoom-controls.fit") : `${Math.round(displayScale * 100)}%`}
      </span>
    </div>
  )
}
