import * as React from "react"
import { Eye, EyeOff, FlipHorizontal2, Trash2 } from "lucide-react"
import { useAppStore } from "@shared/store"
import type { CombineMode, Mask } from "@engine/domain/masks"
import { formatSigned } from "@shared/lib/format"
import {
  Button,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Toggle
} from "@shared/ui"
import { MASK_PARAMS, SliderRow, BrushSlider } from "./MaskSliders"

const COMBINE_OPTIONS: Array<{ value: CombineMode; label: string }> = [
  { value: "new", label: "New mask" },
  { value: "add", label: "Add" },
  { value: "subtract", label: "Subtract" },
  { value: "intersect", label: "Intersect" }
]

/** Short glyph shown on a component card to signal how it folds into its group. */
const COMBINE_GLYPH: Record<Exclude<CombineMode, "new">, string> = {
  add: "+",
  subtract: "−",
  intersect: "∩"
}

export function MaskCard({ mask, index }: { mask: Mask; index: number }): React.JSX.Element {
  const activeMaskId = useAppStore(s => s.editor.activeMaskId)
  const brushSettings = useAppStore(s => s.editor.brushSettings)
  const updateMask = useAppStore(s => s.editor.updateMask)
  const deleteMask = useAppStore(s => s.editor.deleteMask)
  const setActiveMask = useAppStore(s => s.editor.setActiveMask)
  const setActiveTool = useAppStore(s => s.editor.setActiveTool)
  const setMaskAdjustment = useAppStore(s => s.editor.setMaskAdjustment)
  const setBrushSettings = useAppStore(s => s.editor.setBrushSettings)
  const commitHistory = useAppStore(s => s.editor.commitHistory)

  const isActive = mask.id === activeMaskId
  const combineMode: CombineMode = mask.combineMode ?? "new"
  // The first mask always starts a group; only later masks can combine into one.
  const canCombine = index > 0
  const isComponent = canCombine && combineMode !== "new"

  const selectMask = (): void => {
    setActiveMask(mask.id)
    if (mask.kind === "brush" || mask.kind === "linear" || mask.kind === "radial") {
      setActiveTool(mask.kind)
    }
  }

  const setCombine = (mode: CombineMode): void => {
    updateMask(mask.id, { combineMode: mode })
    commitHistory(`Mask Combine ${mode}`)
  }

  return (
    <div
      className={`rounded-md border border-panel-border bg-panel p-2 ${isActive ? "ring-1 ring-selection" : ""} ${isComponent ? "ml-3 border-l-2 border-l-selection/60" : ""}`}
    >
      <div className="flex items-center gap-1">
        {isComponent && (
          <span
            className="shrink-0 font-mono text-xs font-semibold text-selection"
            title={`Combines into the group above (${combineMode})`}
            aria-hidden="true"
          >
            {COMBINE_GLYPH[combineMode]}
          </span>
        )}
        <Toggle
          pressed={mask.enabled}
          onPressedChange={on => updateMask(mask.id, { enabled: on })}
          size="sm"
          className="h-6 min-w-6 shrink-0 px-0 [&_svg]:size-3.5"
          aria-label={mask.enabled ? `Hide mask ${mask.name}` : `Show mask ${mask.name}`}
        >
          {mask.enabled ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
        </Toggle>
        <button
          type="button"
          onClick={selectMask}
          className="min-w-0 flex-1 truncate rounded px-1 py-0.5 text-left text-xs text-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          title={mask.name}
        >
          {mask.name}
        </button>
        <Toggle
          pressed={mask.invert}
          onPressedChange={on => updateMask(mask.id, { invert: on })}
          size="sm"
          className="h-6 min-w-6 shrink-0 px-0 [&_svg]:size-3.5"
          aria-label={`Invert mask ${mask.name}`}
        >
          <FlipHorizontal2 aria-hidden="true" />
        </Toggle>
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6 shrink-0 [&_svg]:size-3.5"
          aria-label={`Delete mask ${mask.name}`}
          onClick={() => deleteMask(mask.id)}
        >
          <Trash2 aria-hidden="true" />
        </Button>
      </div>

      {isActive && (
        <div className="mt-2 flex flex-col gap-2">
          {canCombine && (
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs text-muted-foreground">Combine</Label>
              <Select value={combineMode} onValueChange={v => setCombine(v as CombineMode)}>
                <SelectTrigger className="h-7 w-32 text-xs" aria-label="Combine mode">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {COMBINE_OPTIONS.map(opt => (
                    <SelectItem key={opt.value} value={opt.value} className="text-xs">
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <SliderRow
            label="Density"
            hint="Caps the maximum overall strength, no matter how many times you brush over an area."
            value={mask.density}
            min={0}
            max={100}
            step={1}
            decimals={0}
            onChange={v => updateMask(mask.id, { density: v })}
            onCommit={v => commitHistory(`Mask Density ${v}`)}
          />

          {mask.kind === "radial" && (
            <>
              <SliderRow
                label="Feather"
                value={mask.feather}
                min={0}
                max={100}
                step={1}
                decimals={0}
                onChange={v => updateMask(mask.id, { feather: v })}
                onCommit={v => commitHistory(`Mask Feather ${v}`)}
              />
              <SliderRow
                label="Angle"
                value={mask.angle}
                min={-180}
                max={180}
                step={1}
                decimals={0}
                onChange={v => updateMask(mask.id, { angle: v })}
                onCommit={v => commitHistory(`Mask Angle ${formatSigned(v, 0)}°`)}
              />
            </>
          )}

          {mask.kind === "brush" && (
            <div className="flex flex-col gap-2 rounded bg-muted/50 p-2">
              <p className="text-[11px] text-muted-foreground">Paint with K</p>
              <div className="flex items-center justify-between">
                <Label htmlFor={`mask-erase-${mask.id}`} className="text-xs">
                  Erase
                </Label>
                <Switch
                  id={`mask-erase-${mask.id}`}
                  checked={brushSettings.erase}
                  onCheckedChange={on => setBrushSettings({ erase: on })}
                />
              </div>
              <BrushSlider
                label="Size"
                hint="Brush diameter. Large for broad areas like sky, small for fine detail like eyes."
                value={brushSettings.size}
                min={5}
                max={300}
                onChange={v => setBrushSettings({ size: v })}
              />
              <BrushSlider
                label="Feather"
                hint="Edge softness. Higher blends the stroke smoothly into the surrounding area — good for skin."
                value={brushSettings.feather}
                min={0}
                max={100}
                onChange={v => setBrushSettings({ feather: v })}
              />
              <BrushSlider
                label="Flow"
                hint="Strength applied per stroke. Lower it to build up an effect gradually with repeated passes."
                value={brushSettings.flow}
                min={0}
                max={100}
                onChange={v => setBrushSettings({ flow: v })}
              />
            </div>
          )}

          {isComponent ? (
            <p className="border-t border-panel-border pt-2 text-[11px] text-muted-foreground">
              Adjustments come from the group&apos;s base mask — this mask only shapes the coverage.
            </p>
          ) : (
            <div className="flex flex-col gap-2 border-t border-panel-border pt-2">
              {MASK_PARAMS.map(param => (
                <SliderRow
                  key={param.key}
                  label={param.label}
                  value={mask.adjustments[param.key]}
                  min={param.min}
                  max={param.max}
                  step={param.step}
                  decimals={param.decimals}
                  onChange={v => setMaskAdjustment(mask.id, param.key, v)}
                  onCommit={v => commitHistory(`Mask ${param.label} ${formatSigned(v, param.decimals)}`)}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
