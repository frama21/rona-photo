import { labelOf } from "../../../lib/labels"
import { Trash2 } from "lucide-react"
import { useAppStore } from "@shared/store"
import type { ToolType } from "@shared/store"
import type { RetouchSpot } from "@engine/domain/edit-settings"
import {
  Badge,
  Button,
  CHIP_CLASS,
  Label,
  NumberField,
  Slider,
  SliderField,
  ToggleGroup,
  ToggleGroupItem
} from "@shared/ui"
import { announce } from "@shared/a11y"
import { setSpotField, spotFields, type SpotField } from "../../../viewer/lib/retouch-keys"
import { PanelActions, PanelCaption, ResetPanelButton } from "./PanelChrome"
import { useT, type MessageKey } from "@shared/i18n"

function BrushSettingRow(props: {
  label: string
  min: number
  max: number
  value: number
  onChange: (v: number) => void
}): React.JSX.Element {
  const { label, min, max, value, onChange } = props
  return (
    <SliderField label={label} value={<span className="text-xs tabular-nums text-muted-foreground">{value}</span>}>
      <Slider
        aria-label={label}
        min={min}
        max={max}
        step={1}
        value={[value]}
        onValueChange={([v]) => onChange(v)}
      />
    </SliderField>
  )
}

/** The three spot tools, in the order the PRD's L3.6 table lists them. */
const SPOT_TOOLS: Array<{ tool: ToolType; label: string }> = [
  { tool: "heal", label: "Heal" },
  { tool: "clone", label: "Clone" },
  { tool: "redeye", label: "Red Eye" }
]

/** Numeric position of a spot's destination and its source offset (SRS-CTL-013). */
function SpotFields({ spot, number }: { spot: RetouchSpot; number: number }): React.JSX.Element {
  const t = useT()
  const f = spotFields(spot)
  const fields: Array<{ field: SpotField; labelKey: MessageKey }> = [
    { field: "x", labelKey: "develop.retouch-panel.field-x" },
    { field: "y", labelKey: "develop.retouch-panel.field-y" },
    ...(spot.mode === "redeye"
      ? []
      : [
          { field: "offsetX" as const, labelKey: "develop.retouch-panel.field-offset-x" as const },
          { field: "offsetY" as const, labelKey: "develop.retouch-panel.field-offset-y" as const }
        ])
  ]
  /**
   * Changes a field of the selected spot (one undo step).
   * @param field - The field.
   * @param v - The new value.
   */
  const apply = (field: SpotField, v: number): void => {
    const { editor } = useAppStore.getState()
    editor.setAdjustment(
      "retouch",
      editor.editSettings.retouch.map(s => (s.id === spot.id ? { ...s, ...setSpotField(s, field, v) } : s))
    )
  }
  return (
    <fieldset className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 pb-1">
      <legend className="sr-only">{t("develop.retouch-panel.position", { number })}</legend>
      {fields.map(({ field, labelKey }) => (
        <div key={field} className="flex items-center justify-between gap-1.5">
          <Label htmlFor={`spot-${spot.id}-${field}`} className="text-xs text-muted-foreground">
            {t(labelKey)}
          </Label>
          <NumberField
            id={`spot-${spot.id}-${field}`}
            aria-label={t("develop.retouch-panel.spot-field", {
              spot: t("develop.retouch-panel.spot", { number }),
              label: t(labelKey)
            })}
            className="w-16"
            min={field === "offsetX" || field === "offsetY" ? -100 : 0}
            max={100}
            step={0.1}
            decimals={1}
            value={f[field]}
            onValueChange={v => apply(field, v)}
            onValueCommit={v => {
              apply(field, v)
              useAppStore.getState().editor.commitHistory(`Spot ${number} ${field}`)
              announce(`${t("develop.retouch-panel.spot", { number })} ${t(labelKey)} ${v}%`)
            }}
          />
        </div>
      ))}
    </fieldset>
  )
}

export function RetouchPanel({ compact = false }: { compact?: boolean } = {}): React.JSX.Element {
  const t = useT()

  const brushSettings = useAppStore(s => s.editor.brushSettings)
  const spots = useAppStore(s => s.editor.editSettings.retouch)
  const activeTool = useAppStore(s => s.editor.activeTool)

  /**
   * Deletes a spot (one undo step).
   * @param id - The spot id.
   */
  const deleteSpot = (id: string): void => {
    const { editor } = useAppStore.getState()
    const remaining = (editor.editSettings.retouch as RetouchSpot[]).filter(s => s.id !== id)
    editor.setAdjustment("retouch", remaining)
    editor.commitHistory("Delete Retouch Spot")
  }

  /** Deletes every spot (one undo step). */
  const clearAll = (): void => {
    const { editor } = useAppStore.getState()
    editor.setAdjustment("retouch", [])
    editor.commitHistory("Clear Retouch Spots")
  }

  const current = SPOT_TOOLS.some(t => t.tool === activeTool) ? activeTool : ""
  /**
   * Arms a retouch tool.
   * @param v - The tool, or empty for none.
   * @returns Nothing.
   */
  const setTool = (v: string): void => useAppStore.getState().editor.setActiveTool((v || "none") as ToolType)

  return (
    <div>
      {compact ? (
        // Mobile: the tools are chips on one row with the reset, like the other panels' section chips.
        // Tapping the active tool again puts it down (same as the desktop toggle group).
        <div
          role="group"
          aria-label={t("develop.retouch-panel.retouch-tool")}
          className="mb-1 flex items-center gap-1"
        >
          <div className="no-scrollbar -mx-1 flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1 py-0.5">
            {SPOT_TOOLS.map(({ tool, label }) => (
              <button
                key={tool}
                type="button"
                aria-pressed={current === tool}
                data-active={current === tool ? "" : undefined}
                className={CHIP_CLASS}
                onClick={() => setTool(current === tool ? "" : tool)}
              >
                {labelOf(t, label)}
              </button>
            ))}
          </div>
          <ResetPanelButton panel="retouch" className="shrink-0 pointer-coarse:size-8" />
        </div>
      ) : (
        <>
          <PanelActions panel="retouch" />
          <ToggleGroup
            type="single"
            value={current}
            onValueChange={setTool}
            aria-label={t("develop.retouch-panel.retouch-tool")}
            className="justify-start pb-1"
          >
            {SPOT_TOOLS.map(({ tool, label }) => (
              <ToggleGroupItem key={tool} value={tool} className="h-7 px-2 text-xs">
                {labelOf(t, label)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </>
      )}
      <PanelCaption>
        {activeTool === "redeye"
          ? t("develop.retouch-panel.caption-redeye")
          : t("develop.retouch-panel.caption-spot")}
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
          <p className="text-xs text-muted-foreground">{t("develop.retouch-panel.no-retouch-spots-yet")}</p>
        ) : (
          spots.map((spot, i) => (
            <details key={spot.id} className="rounded-sm bg-surface-hover px-2 py-1">
              <summary className="flex cursor-pointer items-center justify-between gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className="flex items-center gap-1.5 text-xs text-foreground">
                  <Badge variant="secondary" className="px-1.5 py-0 text-xs capitalize">
                    {t(`develop.retouch-panel.mode-${spot.mode}`)}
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
              </summary>
              <SpotFields spot={spot} number={i + 1} />
            </details>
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
