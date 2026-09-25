import { labelOf } from "../../../../helpers/labels.helper"
import { FlipHorizontal2, FlipVertical2, RotateCcw, RotateCw } from "lucide-react"
import { cn } from "@/shared/helpers/cn.helper"
import type { CropAspect, ParamMeta } from "@/shared/entities/edit-settings"
import { aspectValue, rotateCropRect90 } from "@/core/render/helpers/crop-math.helper"
import { ASPECT_PRESETS } from "@/core/render/constants/crop-math.constant"
import { cropInPixels, setCropField, type CropField } from "../../../viewer/helpers/crop-keys.helper"
import { useCropSource } from "../../../../hooks/use-crop-source.hook"
import { announce } from "@/shared/components/a11y"
import { dispatchTransformPulse } from "../../../viewer/helpers/transform-pulse.helper"
import { applyCropAspect } from "../../../viewer"
import {
  Button,
  IconTooltip,
  Input,
  Label,
  NumberField,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch
} from "@/shared/components/ui"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { PanelCaption, ResetPanelButton } from "./PanelChrome"
import { useT, type MessageKey } from "@/shared/i18n"
import { useEditorStore } from "../../../../stores/editor.store"

const CROP_FIELDS: Array<{ field: CropField; labelKey: MessageKey }> = [
  { field: "x", labelKey: "develop.crop-panel.field-x" },
  { field: "y", labelKey: "develop.crop-panel.field-y" },
  { field: "width", labelKey: "develop.crop-panel.field-width" },
  { field: "height", labelKey: "develop.crop-panel.field-height" }
]

const ANGLE_META: ParamMeta = {
  label: "Angle",
  min: -45,
  max: 45,
  step: 0.1,
  decimals: 1,
  defaultValue: 0
}

export function CropPanel({ compact = false }: { compact?: boolean } = {}): React.JSX.Element {
  const t = useT()

  const crop = useEditorStore(s => s.editSettings.crop)
  const flipH = useEditorStore(s => s.editSettings.geometry.flipH)
  const flipV = useEditorStore(s => s.editSettings.geometry.flipV)
  const source = useCropSource()
  const imageAspect = source.width / source.height

  // Shared with the viewer's floating crop toolbar so both stay in sync.
  /**
   * Applies a crop aspect ratio.
   * @param aspect - The aspect preset.
   * @param customRatio - Width and height for a custom ratio.
   */
  const applyAspect = (aspect: CropAspect, customRatio?: [number, number]): void => {
    applyCropAspect(aspect, imageAspect, customRatio)
  }

  /**
   * Changes one side of the custom ratio and applies it.
   * @param index - 0 for width, 1 for height.
   * @param raw - The typed value.
   */
  const handleCustomRatio = (index: 0 | 1, raw: string): void => {
    const n = Number(raw)
    if (!Number.isFinite(n) || n <= 0) return
    const next: [number, number] = [...crop.customRatio]
    next[index] = n
    applyAspect("custom", next)
  }

  /**
   * Sets a crop field typed in pixels, keeping the aspect ratio.
   * @param field - The field.
   * @param px - The value in pixels.
   */
  const setField = (field: CropField, px: number): void => {
    const editor = useEditorStore.getState()
    const current = editor.editSettings.crop
    const aspect = aspectValue(current.aspectRatio, current.customRatio, imageAspect)
    editor.setAdjustment("crop.enabled", true)
    editor.setAdjustment("crop.rect", setCropField(current.rect, field, px, source, aspect))
  }

  /**
   * Toggles a boolean setting (one undo step).
   * @param path - The setting's dot-path.
   * @param checked - The new state.
   * @param label - The history label.
   */
  const setSwitch = (path: string, checked: boolean, label: string): void => {
    const editor = useEditorStore.getState()
    editor.setAdjustment(path, checked)
    editor.commitHistory(`${label} ${checked ? "On" : "Off"}`)
  }

  // Hard 90° turn of the whole photo — distinct from the continuous Angle
  // (straighten) slider below. Carries the crop rect along with it so the
  // same visual selection stays framed, just reoriented.
  /**
   * Rotates the photo a quarter turn, keeping the crop on the same content.
   * @param direction - 1 clockwise, -1 counter-clockwise.
   */
  const rotateQuarter = (direction: 1 | -1): void => {
    const editor = useEditorStore.getState()
    const rotate90 = editor.editSettings.geometry.rotate90
    const next = (((rotate90 + direction * 90) % 360) + 360) % 360
    editor.setAdjustment("geometry.rotate90", next)
    editor.setAdjustment("crop.rect", rotateCropRect90(crop.rect, direction))
    editor.commitHistory(direction === 1 ? "Rotate Right" : "Rotate Left")
    dispatchTransformPulse(direction === 1 ? "rotateRight" : "rotateLeft")
  }

  /**
   * Flips the photo (one undo step).
   * @param axis - Horizontal or vertical flip.
   * @param current - Its current state.
   */
  const toggleFlip = (axis: "flipH" | "flipV", current: boolean): void => {
    const editor = useEditorStore.getState()
    editor.setAdjustment(`geometry.${axis}`, !current)
    editor.commitHistory(axis === "flipH" ? "Flip Horizontal" : "Flip Vertical")
    dispatchTransformPulse(axis)
  }

  return (
    <div>
      {/* Opening/closing this section arms and disarms the crop tool (see
          AdjustmentPanel), so these buttons only handle orientation. */}
      <div className="mb-2 grid grid-cols-4 gap-1">
        <IconTooltip label={t("develop.crop-panel.rotate-left-90")} side="top">
          <Button
            variant="outline"
            size="icon"
            className="h-7 w-full [&_svg]:size-3.5"
            aria-label={t("develop.crop-panel.rotate-left-90")}
            onClick={() => rotateQuarter(-1)}
          >
            <RotateCcw aria-hidden="true" />
          </Button>
        </IconTooltip>
        <IconTooltip label={t("develop.crop-panel.rotate-right-90")} side="top">
          <Button
            variant="outline"
            size="icon"
            className="h-7 w-full [&_svg]:size-3.5"
            aria-label={t("develop.crop-panel.rotate-right-90")}
            onClick={() => rotateQuarter(1)}
          >
            <RotateCw aria-hidden="true" />
          </Button>
        </IconTooltip>
        <IconTooltip label={t("develop.crop-panel.flip-horizontal")} side="top">
          <Button
            variant={flipH ? "secondary" : "outline"}
            size="icon"
            className="h-7 w-full [&_svg]:size-3.5"
            aria-label={t("develop.crop-panel.flip-horizontal")}
            aria-pressed={flipH}
            onClick={() => toggleFlip("flipH", flipH)}
          >
            <FlipHorizontal2 aria-hidden="true" />
          </Button>
        </IconTooltip>
        <IconTooltip label={t("develop.crop-panel.flip-vertical")} side="top">
          <Button
            variant={flipV ? "secondary" : "outline"}
            size="icon"
            className="h-7 w-full [&_svg]:size-3.5"
            aria-label={t("develop.crop-panel.flip-vertical")}
            aria-pressed={flipV}
            onClick={() => toggleFlip("flipV", flipV)}
          >
            <FlipVertical2 aria-hidden="true" />
          </Button>
        </IconTooltip>
      </div>
      <div className="flex items-center gap-2">
        <Label htmlFor="crop-aspect-select" className="w-18 shrink-0 text-xs text-muted-foreground">
          {t("common.aspect")}
        </Label>
        <Select value={crop.aspectRatio} onValueChange={v => applyAspect(v as CropAspect)}>
          <SelectTrigger
            id="crop-aspect-select"
            className="h-7 flex-1 text-xs"
            aria-label={t("common.crop-aspect-ratio")}
          >
            <SelectValue placeholder={t("common.aspect")} />
          </SelectTrigger>
          <SelectContent>
            {ASPECT_PRESETS.map(p => (
              <SelectItem key={p.value} value={p.value} className="text-xs">
                {labelOf(t, p.label)}
              </SelectItem>
            ))}
            <SelectItem value="custom" className="text-xs">
              {t("common.custom")}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>
      {crop.aspectRatio === "custom" ? (
        <div className="mt-1.5 flex items-center gap-1.5 pl-20">
          <Input
            id="crop-ratio-width"
            name="crop-ratio-width"
            type="number"
            min={0.1}
            step={0.1}
            value={crop.customRatio[0]}
            onChange={e => handleCustomRatio(0, e.target.value)}
            className="h-7 w-16 text-xs"
            aria-label={t("develop.crop-panel.custom-aspect-width")}
          />
          <span className="text-xs text-muted-foreground">:</span>
          <Input
            id="crop-ratio-height"
            name="crop-ratio-height"
            type="number"
            min={0.1}
            step={0.1}
            value={crop.customRatio[1]}
            onChange={e => handleCustomRatio(1, e.target.value)}
            className="h-7 w-16 text-xs"
            aria-label={t("develop.crop-panel.custom-aspect-height")}
          />
        </div>
      ) : null}
      <fieldset className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1">
        <legend className="sr-only">{t("develop.crop-panel.position-size")}</legend>
        {CROP_FIELDS.map(({ field, labelKey }) => (
          <div key={field} className="flex items-center justify-between gap-1.5">
            <Label htmlFor={`crop-field-${field}`} className="text-xs text-muted-foreground">
              {t(labelKey)}
            </Label>
            <NumberField
              id={`crop-field-${field}`}
              aria-label={t(labelKey)}
              className="w-16"
              min={field === "width" || field === "height" ? 1 : 0}
              max={field === "x" || field === "width" ? source.width : source.height}
              step={1}
              value={cropInPixels(crop.rect, source)[field]}
              onValueChange={px => setField(field, px)}
              onValueCommit={px => {
                setField(field, px)
                useEditorStore.getState().commitHistory("Crop")
                announce(
                  t(
                    "develop.crop.announce",
                    cropInPixels(useEditorStore.getState().editSettings.crop.rect, source)
                  )
                )
              }}
            />
          </div>
        ))}
      </fieldset>
      <div className="mt-1.5">
        <AdjustmentSlider
          label={t("common.angle")}
          historyLabel="Crop Angle"
          path="crop.angle"
          meta={ANGLE_META}
        />
      </div>
      {/* Mobile: both switches and Reset share one row; desktop keeps them stacked. */}
      <div className={cn("mt-1 flex items-center gap-3", !compact && "flex-col items-start gap-2")}>
        <div className="flex items-center gap-2">
          <Switch
            id="crop-constrain"
            checked={crop.constrainToImage}
            onCheckedChange={v => setSwitch("crop.constrainToImage", v, "Constrain Crop")}
          />
          <Label htmlFor="crop-constrain" className="text-xs">
            {t("develop.crop-panel.constrain-to-image")}
          </Label>
        </div>
        <div className={cn("flex items-center gap-2", compact ? "flex-1" : "w-full")}>
          <Switch
            id="crop-enabled"
            checked={crop.enabled}
            onCheckedChange={v => setSwitch("crop.enabled", v, "Crop")}
          />
          <Label htmlFor="crop-enabled" className="text-xs">
            {t("develop.crop-panel.enable-crop")}
          </Label>
          {compact ? (
            <ResetPanelButton panel="crop" className="ml-auto shrink-0 pointer-coarse:size-8" />
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto h-6 px-1.5 text-xs"
              onClick={() => useEditorStore.getState().resetPanelSettings("crop")}
            >
              {t("develop.crop-panel.reset-crop")}
            </Button>
          )}
        </div>
      </div>
      {!compact && <PanelCaption>{t("develop.crop-panel.crop-tool-r-drag")}</PanelCaption>}
    </div>
  )
}
