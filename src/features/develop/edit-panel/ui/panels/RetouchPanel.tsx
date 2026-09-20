import { labelOf } from "../../../lib/labels"
import { Trash2 } from "lucide-react"
import { useAppStore } from "@shared/store"
import type { ToolType } from "@shared/store"
import type { RetouchSpot } from "@engine/domain/edit-settings"
import { Badge, Button, Slider, ToggleGroup, ToggleGroupItem } from "@shared/ui"
import { PanelActions, PanelCaption } from "./PanelChrome"
import { useT } from "@shared/i18n"

function BrushSettingRow(props: {
  label: string
  min: number
  max: number
  value: number
  onChange: (v: number) => void
}): React.JSX.Element {
  const { label, min, max, value, onChange } = props
  return (
    <div className="flex items-center gap-2 py-1.5">
      <span className="w-18 shrink-0 truncate text-xs text-muted-foreground">{label}</span>
      <Slider
        aria-label={label}
        min={min}
        max={max}
        step={1}
        value={[value]}
        onValueChange={([v]) => onChange(v)}
        className="flex-1 py-1.5"
      />
      <span className="w-11 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{value}</span>
    </div>
  )
}

/** The three spot tools, in the order the PRD's L3.6 table lists them. */
const SPOT_TOOLS: Array<{ tool: ToolType; label: string }> = [
  { tool: "heal", label: "Heal" },
  { tool: "clone", label: "Clone" },
  { tool: "redeye", label: "Red Eye" }
]

export function RetouchPanel(): React.JSX.Element {
  const t = useT()

  const brushSettings = useAppStore(s => s.editor.brushSettings)
  const spots = useAppStore(s => s.editor.editSettings.retouch)
  const activeTool = useAppStore(s => s.editor.activeTool)

  const deleteSpot = (id: string): void => {
    const { editor } = useAppStore.getState()
    const remaining = (editor.editSettings.retouch as RetouchSpot[]).filter(s => s.id !== id)
    editor.setAdjustment("retouch", remaining)
    editor.commitHistory("Delete Retouch Spot")
  }

  const clearAll = (): void => {
    const { editor } = useAppStore.getState()
    editor.setAdjustment("retouch", [])
    editor.commitHistory("Clear Retouch Spots")
  }

  return (
    <div>
      <PanelActions panel="retouch" />
      <ToggleGroup
        type="single"
        value={SPOT_TOOLS.some(t => t.tool === activeTool) ? activeTool : ""}
        onValueChange={v => useAppStore.getState().editor.setActiveTool((v || "none") as ToolType)}
        aria-label={t("develop.retouch-panel.retouch-tool")}
        className="justify-start pb-1"
      >
        {SPOT_TOOLS.map(({ tool, label }) => (
          <ToggleGroupItem key={tool} value={tool} className="h-7 px-2 text-xs">
            {labelOf(t, label)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <PanelCaption>
        {activeTool === "redeye"
          ? "Click each red pupil. The circle only has to cover the eye — the red is found within it."
          : "Click the photo to place a spot, then drag either ring. Alt+click removes one."}
      </PanelCaption>
      <BrushSettingRow
        label={t("develop.retouch-panel.brush-size")}
        min={5}
        max={300}
        value={brushSettings.size}
        onChange={v => useAppStore.getState().editor.setBrushSettings({ size: v })}
      />
      <BrushSettingRow
        label={t("common.feather")}
        min={0}
        max={100}
        value={brushSettings.feather}
        onChange={v => useAppStore.getState().editor.setBrushSettings({ feather: v })}
      />
      <PanelCaption>{t("develop.retouch-panel.spot-opacity-is-fixed")}</PanelCaption>
      <div className="mt-2 space-y-1">
        {spots.length === 0 ? (
          <p className="text-xs text-muted-foreground/70">{t("develop.retouch-panel.no-retouch-spots-yet")}</p>
        ) : (
          spots.map((spot, i) => (
            <div
              key={spot.id}
              className="flex items-center justify-between gap-2 rounded-sm bg-surface-hover px-2 py-1"
            >
              <span className="flex items-center gap-1.5 text-xs text-foreground">
                <Badge variant="secondary" className="px-1.5 py-0 text-xs capitalize">
                  {spot.mode === "redeye" ? "red eye" : spot.mode}
                </Badge>
                {t("develop.retouch-panel.spot", { number: i + 1 })}
              </span>
              <button
                type="button"
                aria-label={t("develop.retouch-panel.delete-spot", { number: i + 1 })}
                onClick={() => deleteSpot(spot.id)}
                className="shrink-0 rounded-sm p-0.5 text-muted-foreground hover:text-status-error focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ))
        )}
      </div>
      {spots.length > 0 ? (
        <Button variant="outline" size="sm" className="mt-2 h-7 w-full text-xs" onClick={clearAll}>
          {t("develop.retouch-panel.clear-all")}
        </Button>
      ) : null}
      <PanelCaption>{t("develop.retouch-panel.heal-is-q-red")}</PanelCaption>
    </div>
  )
}
