/** Floating zoom controls, bottom-right of the viewer (UID §7.2). */

import { useShortcutKey } from "@/shared/components/shortcut-key"
import { Maximize, Minus, Plus } from "lucide-react"
import { Button, IconTooltip } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import type { ZoomControlsProps } from "@/modules/develop/components/viewer/types/zoom-controls.types"
import { zoomTo } from "@/modules/develop/components/viewer/helpers/zoom-controls.helper"

export function ZoomControls({ displayScale, isFit }: Readonly<ZoomControlsProps>) {
  const t = useT()
  const zoomOutKey = useShortcutKey("zoomOut")
  const zoomFitKey = useShortcutKey("zoomFit")
  const zoomInKey = useShortcutKey("zoomIn")

  return (
    <div className="absolute bottom-3 right-3 z-(--z-panel) flex items-center gap-1 rounded-md border border-panel-border bg-toolbar px-2 py-1">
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
