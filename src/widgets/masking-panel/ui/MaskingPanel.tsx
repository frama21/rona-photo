/** Masking panel: create/select masks and edit local adjustments (UID §7.3, PRD L3.5). */
import * as React from "react"
import {
  Circle,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Image as ImageIcon,
  MoveVertical,
  Paintbrush,
  Plus,
  Sparkles,
  Trash2
} from "lucide-react"
import { useAppStore } from "@shared/store"
import type { MaskAdjustments } from "@engine/domain/edit-settings"
import type { CombineMode, Mask } from "@engine/domain/masks"
import { MAX_MASKS_PER_IMAGE } from "@shared/config/constants"
import { formatSigned } from "@shared/lib/format"
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Slider,
  Switch,
  Toggle,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  toast
} from "@shared/ui"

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

interface MaskParamMeta {
  key: keyof MaskAdjustments
  label: string
  min: number
  max: number
  step: number
  decimals: number
}

const MASK_PARAMS: MaskParamMeta[] = [
  { key: "exposure", label: "Exposure", min: -5, max: 5, step: 0.01, decimals: 2 },
  { key: "contrast", label: "Contrast", min: -100, max: 100, step: 1, decimals: 0 },
  { key: "highlights", label: "Highlights", min: -100, max: 100, step: 1, decimals: 0 },
  { key: "shadows", label: "Shadows", min: -100, max: 100, step: 1, decimals: 0 },
  { key: "whites", label: "Whites", min: -100, max: 100, step: 1, decimals: 0 },
  { key: "blacks", label: "Blacks", min: -100, max: 100, step: 1, decimals: 0 },
  { key: "temp", label: "Temp", min: -100, max: 100, step: 1, decimals: 0 },
  { key: "tint", label: "Tint", min: -100, max: 100, step: 1, decimals: 0 },
  { key: "saturation", label: "Saturation", min: -100, max: 100, step: 1, decimals: 0 },
  { key: "clarity", label: "Clarity", min: -100, max: 100, step: 1, decimals: 0 }
]

/** Keys Radix's Slider treats as value-changing — used to bracket the
 *  overlay-suppress flag around a keyboard interaction (see SliderRow). */
const SLIDER_KEYS = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "PageUp",
  "PageDown",
  "Home",
  "End"
])

/** Label that reveals a short explanation on hover — the dotted underline is
 *  the only hint it needs; no one has to be told to hover it first. */
function HintLabel({ text, hint }: { text: string; hint?: string }): React.JSX.Element {
  if (!hint) return <span className="text-xs text-muted-foreground">{text}</span>
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="cursor-help text-xs text-muted-foreground underline decoration-dotted underline-offset-2">
          {text}
        </span>
      </TooltipTrigger>
      <TooltipContent side="left" className="max-w-56 text-xs">
        {hint}
      </TooltipContent>
    </Tooltip>
  )
}

function SliderRow({
  label,
  hint,
  value,
  min,
  max,
  step,
  decimals,
  onChange,
  onCommit
}: {
  label: string
  hint?: string
  value: number
  min: number
  max: number
  step: number
  decimals: number
  onChange: (v: number) => void
  onCommit: (v: number) => void
}): React.JSX.Element {
  const setSuppressMaskOverlay = useAppStore(s => s.editor.setSuppressMaskOverlay)
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center justify-between">
        <HintLabel text={label} hint={hint} />
        <span className="text-xs tabular-nums text-foreground">{value.toFixed(decimals)}</span>
      </div>
      <Slider
        value={[value]}
        min={min}
        max={max}
        step={step}
        // The suppress toggle is bracketed by raw pointer/key lifecycle
        // events, not onValueChange/onValueCommit: for a *controlled*
        // Radix Slider, onValueCommit can fire before onValueChange in the
        // same tick (keyboard), or not fire at all if a drag ends back at
        // its starting value (mouse) — either way the "true" write would
        // stick and the overlay would never come back. Pointer/key down-up
        // pairs always fire regardless of whether the value changed.
        onPointerDown={() => setSuppressMaskOverlay(true)}
        onPointerUp={() => setSuppressMaskOverlay(false)}
        onKeyDown={e => {
          if (SLIDER_KEYS.has(e.key)) setSuppressMaskOverlay(true)
        }}
        onKeyUp={e => {
          if (SLIDER_KEYS.has(e.key)) setSuppressMaskOverlay(false)
        }}
        onValueChange={([v]) => onChange(v)}
        onValueCommit={([v]) => {
          // Re-apply before committing (keyboard commit can precede change)
          onChange(v)
          onCommit(v)
        }}
        aria-label={label}
      />
    </div>
  )
}

/**
 * Live tool-preference sliders (Size/Feather/Flow) for the brush — these
 * write to the shared `brushSettings`, not a per-mask value, so unlike
 * SliderRow they have nothing to commit to history. They also don't suppress
 * the mask overlay: they only shape the *next* stroke, so they can never
 * change what an already-painted stroke looks like — hiding the overlay
 * while adjusting them would blank out already-correct paint for no reason.
 */
function BrushSlider({
  label,
  hint,
  value,
  min,
  max,
  onChange
}: {
  label: string
  hint: string
  value: number
  min: number
  max: number
  onChange: (v: number) => void
}): React.JSX.Element {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center justify-between">
        <HintLabel text={label} hint={hint} />
        <span className="text-xs tabular-nums text-foreground">{Math.round(value)}</span>
      </div>
      <Slider
        value={[value]}
        min={min}
        max={max}
        step={1}
        onValueChange={([v]) => onChange(v)}
        aria-label={label}
      />
    </div>
  )
}

function MaskCard({ mask, index }: { mask: Mask; index: number }): React.JSX.Element {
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

/** Masking panel widget (no props). */
export function MaskingPanel(): React.JSX.Element {
  const masks = useAppStore(s => s.editor.masks)
  const showMaskOverlay = useAppStore(s => s.editor.showMaskOverlay)
  const addMask = useAppStore(s => s.editor.addMask)
  const clearMasks = useAppStore(s => s.editor.clearMasks)
  const setShowMaskOverlay = useAppStore(s => s.editor.setShowMaskOverlay)

  const atCapacity = masks.length >= MAX_MASKS_PER_IMAGE
  const [aiBusy, setAiBusy] = React.useState(false)

  /**
   * AI masks are fully automatic (PRD FR-AI-002): PicoDet-S detects a person
   * and U²-Net segments that region (or the whole photo, if none is found) —
   * no click on the photo is needed. Progress shows in the status bar via
   * generateSubjectMask's own startOperation/completeOperation.
   */
  const runAIMask = React.useCallback(async (kind: "subject" | "background") => {
    const state = useAppStore.getState()
    const record = state.catalog.images.find(i => i.id === state.editor.editingImageId)
    if (!record) return
    setAiBusy(true)
    try {
      const [{ loadEditBitmap }, ai] = await Promise.all([
        import("@features/image-processing"),
        import("@features/masking")
      ])
      const bitmap = await loadEditBitmap(record)
      if (!bitmap) throw new Error("Could not load image preview")
      const count = useAppStore.getState().editor.masks.length
      const generated = await ai.generateSubjectMask(bitmap, count, kind === "background")
      useAppStore.getState().editor.addMaskObject(generated.mask)
      toast({
        type: "success",
        title: `${generated.mask.name.split(": ")[1] ?? "AI mask"} created`,
        description: "Adjust its sliders to apply local edits."
      })
    } catch (err) {
      toast({ type: "error", title: "AI mask failed", description: (err as Error).message })
    } finally {
      setAiBusy(false)
    }
  }, [])

  return (
    <div className="flex flex-col gap-2 p-2">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="w-full gap-1.5 text-xs" disabled={atCapacity}>
            <Plus aria-hidden="true" />
            Create Mask
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          <DropdownMenuItem onSelect={() => addMask("brush")}>
            <Paintbrush className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
            Brush
            <DropdownMenuShortcut>K</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => addMask("linear")}>
            <MoveVertical className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
            Linear Gradient
            <DropdownMenuShortcut>M</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => addMask("radial")}>
            <Circle className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
            Radial Gradient
            <DropdownMenuShortcut>Shift+M</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-[10px] font-normal uppercase tracking-wider text-muted-foreground">
            AI Masks — on-device
          </DropdownMenuLabel>
          <DropdownMenuItem
            onSelect={() => void runAIMask("subject")}
            disabled={aiBusy}
            title="Detects and segments the main subject automatically"
          >
            <Sparkles className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
            Select Subject
            <Badge variant="secondary" className="ml-auto text-[10px]">
              AI
            </Badge>
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => void runAIMask("background")}
            disabled={aiBusy}
            title="Inverse of the detected subject"
          >
            <ImageIcon className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
            Select Background
            <Badge variant="secondary" className="ml-auto text-[10px]">
              AI
            </Badge>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {masks.length === 0 ? (
        <p className="px-1 py-2 text-xs text-muted-foreground">
          No masks yet. Create one to apply local adjustments.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {masks.map((mask, index) => (
            <MaskCard key={mask.id} mask={mask} index={index} />
          ))}
        </div>
      )}

      <div className="flex items-center justify-between border-t border-panel-border pt-2">
        <div className="flex items-center gap-2">
          <Switch id="mask-overlay-switch" checked={showMaskOverlay} onCheckedChange={setShowMaskOverlay} />
          <Label htmlFor="mask-overlay-switch" className="text-xs">
            Show overlay
          </Label>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="h-6 px-1.5 text-xs text-status-error hover:text-status-error"
          disabled={masks.length === 0}
          onClick={() => {
            if (window.confirm("Remove all masks from this image?")) {
              clearMasks()
            }
          }}
        >
          Clear All Masks
        </Button>
      </div>
    </div>
  )
}
