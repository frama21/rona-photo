/**
 * Healing on phones and tablets (UID §8.2), Lightroom-style: pick Heal / Clone / Red Eye and tap the photo. A tool is
 * always armed while the panel is open, so the first tap works; the on-photo hint (RetouchHint) says what to tap, so
 * no instructions live here. Size and Feather are the only controls; the spots are a count with Undo last / Clear all.
 */

import { useEffect } from "react"
import { Undo2 } from "lucide-react"
import { cn } from "@/shared/helpers/cn.helpers"
import { CHIP_CLASS, Slider, SliderField } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { labelOf } from "../../../../helpers/labels.helpers"
import { ResetPanelButton } from "./PanelChrome"
import { useEditorStore } from "../../../../stores/editor.store"
import { useDevelopUiStore } from "../../../../stores/develop-ui.store"
import { SPOT_TOOLS } from "../../constants/mobile-retouch-panel.constants"
import { isSpotTool, commitSpots } from "../../helpers/mobile-retouch-panel.helpers"

export function MobileRetouchPanel(): React.JSX.Element {
  const t = useT()
  const activeTool = useEditorStore(s => s.activeTool)
  const brush = useEditorStore(s => s.brushSettings)
  const spots = useEditorStore(s => s.editSettings.retouch)

  // Arm a tool whenever the panel shows without one, so tapping the photo always does something.
  useEffect(() => {
    if (!isSpotTool(activeTool)) useEditorStore.getState().setActiveTool(useDevelopUiStore.getState().lastSpotTool)
  }, [activeTool])

  const current = isSpotTool(activeTool) ? activeTool : useDevelopUiStore.getState().lastSpotTool

  return (
    <div>
      <fieldset
        aria-label={t("develop.retouch-panel.retouch-tool")}
        className="min-w-0 mb-1 flex items-center gap-1"
      >
        <div className="no-scrollbar -mx-1 flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1 py-0.5">
          {SPOT_TOOLS.map(({ tool, label }) => (
            <button
              key={tool}
              type="button"
              aria-pressed={current === tool}
              data-active={current === tool ? "" : undefined}
              className={cn(CHIP_CLASS, "active:scale-95")}
              onClick={() => {
                useDevelopUiStore.getState().setLastSpotTool(tool)
                useEditorStore.getState().setActiveTool(tool)
              }}
            >
              {labelOf(t, label)}
            </button>
          ))}
        </div>
        <ResetPanelButton panel="retouch" className="shrink-0 pointer-coarse:size-8" />
      </fieldset>

      <SliderField
        label={t("develop.retouch-panel.brush-size")}
        value={
          <span className="text-[13px] tabular-nums text-muted-foreground pointer-coarse:text-base">
            {brush.size}
          </span>
        }
      >
        <Slider
          aria-label={t("develop.retouch-panel.brush-size")}
          min={5}
          max={300}
          step={1}
          value={[brush.size]}
          onValueChange={([v]) => useEditorStore.getState().setBrushSettings({ size: v })}
        />
      </SliderField>
      {/* Red Eye finds the pupil itself: feathering has nothing to do there. */}
      {current !== "redeye" && (
        <div className="animate-sub-in">
          <SliderField
            label={t("common.feather")}
            value={
              <span className="text-[13px] tabular-nums text-muted-foreground pointer-coarse:text-base">
                {brush.feather}
              </span>
            }
          >
            <Slider
              aria-label={t("common.feather")}
              min={0}
              max={100}
              step={1}
              value={[brush.feather]}
              onValueChange={([v]) => useEditorStore.getState().setBrushSettings({ feather: v })}
            />
          </SliderField>
        </div>
      )}

      {spots.length > 0 && (
        <div className="animate-rise mt-2 flex items-center gap-2 rounded-md bg-surface-hover/60 px-2 py-1.5">
          <span className="min-w-0 flex-1 text-xs text-muted-foreground" aria-live="polite">
            {t("develop.retouch-panel.spot-count", { count: spots.length })}
          </span>
          <button
            type="button"
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-foreground transition-transform active:scale-95"
            onClick={() => commitSpots(spots.slice(0, -1), "Delete Retouch Spot")}
          >
            <Undo2 className="size-3.5" aria-hidden="true" />
            {t("develop.retouch-panel.undo-last")}
          </button>
          <button
            type="button"
            className="rounded-md px-2 py-1 text-xs font-medium text-status-error transition-transform active:scale-95"
            onClick={() => commitSpots([], "Clear Retouch Spots")}
          >
            {t("develop.retouch-panel.clear-all")}
          </button>
        </div>
      )}
    </div>
  )
}
