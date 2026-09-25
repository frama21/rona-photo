import * as React from "react"
import { Eye, EyeOff, FlipHorizontal2, Trash2 } from "lucide-react"
import { useAppStore } from "@/shared/store"
import type { CombineMode, Mask } from "@/shared/entities/masks"
import { formatSigned } from "@/shared/lib/format"
import {
  Button,
  ChipTabs,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Toggle
} from "@/shared/components/ui"
import { MaskGeometryFields } from "./MaskGeometryFields"
import { MASK_PARAMS, SliderRow, BrushSlider } from "./MaskSliders"
import { useT, type MessageKey } from "@/shared/i18n"

/** Lightroom's mask adjustment groups, as chips on mobile. */
const MASK_GROUPS: Array<{ id: string; labelKey: MessageKey; keys: readonly string[] }> = [
  {
    id: "light",
    labelKey: "develop.panel.light",
    keys: ["exposure", "contrast", "highlights", "shadows", "whites", "blacks"]
  },
  { id: "color", labelKey: "common.color", keys: ["temp", "tint", "saturation"] },
  { id: "effects", labelKey: "develop.panel.effects", keys: ["clarity"] }
]

const COMBINE_OPTIONS: Array<{ value: CombineMode; labelKey: MessageKey }> = [
  { value: "new", labelKey: "masking.mask-card.combine-new" },
  { value: "add", labelKey: "masking.mask-card.combine-add" },
  { value: "subtract", labelKey: "masking.mask-card.combine-subtract" },
  { value: "intersect", labelKey: "masking.mask-card.combine-intersect" }
]

/** Short glyph shown on a component card to signal how it folds into its group. */
const COMBINE_GLYPH: Record<Exclude<CombineMode, "new">, string> = {
  add: "+",
  subtract: "−",
  intersect: "∩"
}

export function MaskCard({
  mask,
  index,
  compact = false
}: {
  mask: Mask
  index: number
  compact?: boolean
}): React.JSX.Element {
  const t = useT()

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

  /** Makes this mask active and arms its drawing tool. */
  const selectMask = (): void => {
    setActiveMask(mask.id)
    if (mask.kind === "brush" || mask.kind === "linear" || mask.kind === "radial") {
      setActiveTool(mask.kind)
    }
  }

  /**
   * Changes how this mask combines with the previous ones (one undo step).
   * @param mode - The combine mode.
   */
  const setCombine = (mode: CombineMode): void => {
    updateMask(mask.id, { combineMode: mode })
    commitHistory(`Mask Combine ${mode}`)
  }

  const combineRow = canCombine && (
    <div className="flex items-center justify-between gap-2">
      <Label className="text-xs text-muted-foreground">{t("masking.mask-card.combine")}</Label>
      <Select value={combineMode} onValueChange={v => setCombine(v as CombineMode)}>
        <SelectTrigger className="h-7 w-32 text-xs" aria-label={t("masking.mask-card.combine-mode")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {COMBINE_OPTIONS.map(opt => (
            <SelectItem key={opt.value} value={opt.value} className="text-xs">
              {t(opt.labelKey)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )

  /** Density, geometry / radial shape and brush controls - the mask itself, not its adjustments. */
  const shapeControls = (
    <>
      <SliderRow
        label={t("masking.mask-card.density")}
        hint="Caps the maximum overall strength, no matter how many times you brush over an area."
        value={mask.density}
        min={0}
        max={100}
        step={1}
        decimals={0}
        onChange={v => updateMask(mask.id, { density: v })}
        onCommit={v => commitHistory(`Mask Density ${v}`)}
      />

      {(mask.kind === "linear" || mask.kind === "radial") && <MaskGeometryFields mask={mask} />}

      {mask.kind === "radial" && (
        <>
          <SliderRow
            label={t("common.feather")}
            value={mask.feather}
            min={0}
            max={100}
            step={1}
            decimals={0}
            onChange={v => updateMask(mask.id, { feather: v })}
            onCommit={v => commitHistory(`Mask Feather ${v}`)}
          />
          <SliderRow
            label={t("common.angle")}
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
        <div className={compact ? "flex flex-col gap-1" : "flex flex-col gap-2 rounded bg-surface-hover/50 p-2"}>
          <p className="text-xs text-muted-foreground">{t("masking.mask-card.paint-with-k")}</p>
          <div className="flex items-center justify-between">
            <Label htmlFor={`mask-erase-${mask.id}`} className="text-xs">
              {t("masking.mask-card.erase")}
            </Label>
            <Switch
              id={`mask-erase-${mask.id}`}
              checked={brushSettings.erase}
              onCheckedChange={on => setBrushSettings({ erase: on })}
            />
          </div>
          <BrushSlider
            label={t("common.size")}
            hint="Brush diameter. Large for broad areas like sky, small for fine detail like eyes."
            value={brushSettings.size}
            min={5}
            max={300}
            onChange={v => setBrushSettings({ size: v })}
          />
          <BrushSlider
            label={t("common.feather")}
            hint="Edge softness. Higher blends the stroke smoothly into the surrounding area — good for skin."
            value={brushSettings.feather}
            min={0}
            max={100}
            onChange={v => setBrushSettings({ feather: v })}
          />
          <BrushSlider
            label={t("masking.mask-card.flow")}
            hint="Strength applied per stroke. Lower it to build up an effect gradually with repeated passes."
            value={brushSettings.flow}
            min={0}
            max={100}
            onChange={v => setBrushSettings({ flow: v })}
          />
        </div>
      )}
    </>
  )

  /**
   * Slider rows for the mask adjustments with these keys.
   * @param keys - The adjustment keys.
   * @returns The slider rows.
   */
  const adjustmentSliders = (keys: readonly string[]) =>
    MASK_PARAMS.filter(param => keys.includes(param.key)).map(param => (
      <SliderRow
        key={param.key}
        label={t(param.labelKey)}
        value={mask.adjustments[param.key]}
        min={param.min}
        max={param.max}
        step={param.step}
        decimals={param.decimals}
        defaultValue={0}
        onChange={v => setMaskAdjustment(mask.id, param.key, v)}
        onCommit={v => commitHistory(`Mask ${param.name} ${formatSigned(v, param.decimals)}`)}
      />
    ))

  const componentNote = (
    <p className="border-t border-panel-border pt-2 text-xs text-muted-foreground">
      {t("masking.mask-card.adjustments-come-from-the")}
    </p>
  )

  const fullBody = (
    <div className="mt-2 flex flex-col gap-2">
      {combineRow}
      {shapeControls}
      {isComponent ? (
        componentNote
      ) : (
        <div className="flex flex-col gap-2 border-t border-panel-border pt-2">
          {adjustmentSliders(MASK_PARAMS.map(p => p.key))}
        </div>
      )}
    </div>
  )

  // Mobile: one group at a time behind chips (Lightroom's grouping) instead of a ~20-control scroll.
  const compactBody = (
    <div className="mt-1">
      <ChipTabs
        aria-label={mask.name}
        tabs={[
          ...(isComponent
            ? []
            : MASK_GROUPS.map(g => ({
                value: g.id,
                label: t(g.labelKey),
                content: <div>{adjustmentSliders(g.keys)}</div>
              }))),
          {
            value: "shape",
            label: t("masking.mask-card.shape"),
            content: (
              <div className="flex flex-col gap-1">
                {combineRow}
                {shapeControls}
              </div>
            )
          }
        ]}
      />
      {isComponent && componentNote}
    </div>
  )

  return (
    <div
      className={`rounded-md border border-panel-border ${compact ? "bg-transparent p-1.5" : "bg-panel p-2"} ${isActive ? "ring-1 ring-selection" : ""} ${isComponent ? "ml-3 border-l-2 border-l-selection/60" : ""}`}
    >
      <div className="flex items-center gap-1">
        {isComponent && (
          <span
            className="shrink-0 font-mono text-xs font-semibold text-selection"
            title={t("masking.mask-card.combines-into-group", { mode: combineMode })}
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
          aria-label={
            mask.enabled
              ? t("masking.mask-card.hide", { name: mask.name })
              : t("masking.mask-card.show", { name: mask.name })
          }
        >
          {mask.enabled ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
        </Toggle>
        <button
          type="button"
          onClick={selectMask}
          className="min-w-0 flex-1 truncate rounded px-1 py-0.5 text-left text-xs pointer-coarse:min-h-10 pointer-coarse:text-sm text-foreground hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          title={mask.name}
        >
          {mask.name}
        </button>
        <Toggle
          pressed={mask.invert}
          onPressedChange={on => updateMask(mask.id, { invert: on })}
          size="sm"
          className="h-6 min-w-6 shrink-0 px-0 [&_svg]:size-3.5"
          aria-label={t("masking.mask-card.invert", { name: mask.name })}
        >
          <FlipHorizontal2 aria-hidden="true" />
        </Toggle>
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6 shrink-0 [&_svg]:size-3.5"
          aria-label={t("masking.mask-card.delete", { name: mask.name })}
          onClick={() => deleteMask(mask.id)}
        >
          <Trash2 aria-hidden="true" />
        </Button>
      </div>

      {isActive && (compact ? compactBody : fullBody)}
    </div>
  )
}
