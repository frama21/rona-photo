import { labelOf } from "../../../lib/labels"
import { FlipHorizontal2, FlipVertical2, RotateCcw, RotateCw } from "lucide-react"
import { useAppStore } from "@shared/store"
import type { CropAspect, ParamMeta } from "@engine/domain/edit-settings"
import { ASPECT_PRESETS, rotateCropRect90 } from "@engine/render/crop-math"
import { dispatchTransformPulse } from "../../../viewer/lib/transform-pulse"
import { applyCropAspect } from "../../../viewer"
import {
  Button,
  IconTooltip,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch
} from "@shared/ui"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { PanelCaption } from "./PanelChrome"
import { useT } from "@shared/i18n"

const ANGLE_META: ParamMeta = {
  label: "Angle",
  min: -45,
  max: 45,
  step: 0.1,
  decimals: 1,
  defaultValue: 0
}

function useImageAspect(): number {
  return useAppStore(s => {
    const id = s.editor.editingImageId ?? s.catalog.activeImageId
    const img = id ? s.catalog.images.find(i => i.id === id) : undefined
    if (!img || img.dimensions.height === 0) return 3 / 2
    const rotate90 = s.editor.editSettings.geometry.rotate90
    const turned = rotate90 === 90 || rotate90 === 270
    const w = turned ? img.dimensions.height : img.dimensions.width
    const h = turned ? img.dimensions.width : img.dimensions.height
    return w / h
  })
}

export function CropPanel(props: { compact?: boolean }): React.JSX.Element {
  const t = useT()

  const { compact } = props
  const crop = useAppStore(s => s.editor.editSettings.crop)
  const flipH = useAppStore(s => s.editor.editSettings.geometry.flipH)
  const flipV = useAppStore(s => s.editor.editSettings.geometry.flipV)
  const imageAspect = useImageAspect()

  // Shared with the viewer's floating crop toolbar so both stay in sync.
  const applyAspect = (aspect: CropAspect, customRatio?: [number, number]): void => {
    applyCropAspect(aspect, imageAspect, customRatio)
  }

  const handleCustomRatio = (index: 0 | 1, raw: string): void => {
    const n = Number(raw)
    if (!Number.isFinite(n) || n <= 0) return
    const next: [number, number] = [...crop.customRatio]
    next[index] = n
    applyAspect("custom", next)
  }

  const setSwitch = (path: string, checked: boolean, label: string): void => {
    const { editor } = useAppStore.getState()
    editor.setAdjustment(path, checked)
    editor.commitHistory(`${label} ${checked ? "On" : "Off"}`)
  }

  // Hard 90° turn of the whole photo — distinct from the continuous Angle
  // (straighten) slider below. Carries the crop rect along with it so the
  // same visual selection stays framed, just reoriented.
  const rotateQuarter = (direction: 1 | -1): void => {
    const { editor } = useAppStore.getState()
    const rotate90 = editor.editSettings.geometry.rotate90
    const next = (((rotate90 + direction * 90) % 360) + 360) % 360
    editor.setAdjustment("geometry.rotate90", next)
    editor.setAdjustment("crop.rect", rotateCropRect90(crop.rect, direction))
    editor.commitHistory(direction === 1 ? "Rotate Right" : "Rotate Left")
    dispatchTransformPulse(direction === 1 ? "rotateRight" : "rotateLeft")
  }

  const toggleFlip = (axis: "flipH" | "flipV", current: boolean): void => {
    const { editor } = useAppStore.getState()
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
      <div className="mt-1.5">
        <AdjustmentSlider
          label={t("common.angle")}
          historyLabel="Crop Angle"
          path="crop.angle"
          meta={ANGLE_META}
          compact={compact}
        />
      </div>
      <div className="mt-1 flex items-center gap-2">
        <Switch
          id="crop-constrain"
          checked={crop.constrainToImage}
          onCheckedChange={v => setSwitch("crop.constrainToImage", v, "Constrain Crop")}
        />
        <Label htmlFor="crop-constrain" className="text-xs">
          {t("develop.crop-panel.constrain-to-image")}
        </Label>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <Switch
          id="crop-enabled"
          checked={crop.enabled}
          onCheckedChange={v => setSwitch("crop.enabled", v, "Crop")}
        />
        <Label htmlFor="crop-enabled" className="text-xs">
          {t("develop.crop-panel.enable-crop")}
        </Label>
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto h-6 px-1.5 text-xs"
          onClick={() => useAppStore.getState().editor.resetPanelSettings("crop")}
        >
          {t("develop.crop-panel.reset-crop")}
        </Button>
      </div>
      <PanelCaption>{t("develop.crop-panel.crop-tool-r-drag")}</PanelCaption>
    </div>
  )
}
