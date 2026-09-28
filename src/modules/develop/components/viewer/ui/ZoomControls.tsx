/** Floating zoom controls, bottom-right of the viewer (UID §7.2). */

import { Maximize, Minus, Plus } from "lucide-react"
import { Button, IconTooltip } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import type { ZoomControlsProps } from "@/modules/develop/components/viewer/types/zoom-controls.types"
import { zoomTo } from "@/modules/develop/components/viewer/helpers/zoom-controls.helper"

export function ZoomControls({ displayScale, isFit }: Readonly<ZoomControlsProps>) {
  const t = useT()

  return (
    <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1 rounded-md border border-panel-border bg-toolbar/90 px-2 py-1 backdrop-blur">
      <IconTooltip label={t("develop.zoom-controls.zoom-out")} side="top">
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          aria-label={t("develop.zoom-controls.zoom-out")}
          onClick={() => zoomTo(displayScale / 1.25)}
        >
          <Minus aria-hidden="true" />
        </Button>
      </IconTooltip>
      <IconTooltip label={t("develop.zoom-controls.fit-to-screen")} side="top">
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          aria-label={t("develop.zoom-controls.fit-to-screen")}
          onClick={() => zoomTo(0)}
        >
          <Maximize aria-hidden="true" />
        </Button>
      </IconTooltip>
      <IconTooltip label={t("develop.zoom-controls.zoom-to-100")} side="top">
        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-1.5 font-mono text-xs"
          aria-label={t("develop.zoom-controls.zoom-to-100")}
          onClick={() => zoomTo(1)}
        >
          1:1
        </Button>
      </IconTooltip>
      <IconTooltip label={t("develop.zoom-controls.zoom-in")} side="top">
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          aria-label={t("develop.zoom-controls.zoom-in")}
          onClick={() => zoomTo(displayScale * 1.25)}
        >
          <Plus aria-hidden="true" />
        </Button>
      </IconTooltip>
      <span className="min-w-10 text-right font-mono text-xs text-muted-foreground">
        {isFit ? t("develop.zoom-controls.fit") : `${Math.round(displayScale * 100)}%`}
      </span>
    </div>
  )
}
