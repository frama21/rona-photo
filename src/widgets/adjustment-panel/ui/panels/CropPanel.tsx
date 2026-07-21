import { Crop as CropIcon, FlipHorizontal2, FlipVertical2, RotateCcw, RotateCw } from "lucide-react"
import { useAppStore } from "@app/store"
import type { CropAspect, ParamMeta } from "@entities/adjustment"
import { ASPECT_PRESETS, nextOrientation, rotateCropRect } from "@features/image-processing"
import { applyCropAspect } from "@widgets/image-viewer/ui/CropOverlay"
import {
  Button,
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
    const aspect = img.dimensions.width / img.dimensions.height
    // A 90°/270° turn swaps the framed aspect the crop rect lives in.
    return s.editor.editSettings.geometry.orientation % 2 === 1 ? 1 / aspect : aspect
  })
}

export function CropPanel(props: { compact?: boolean }): React.JSX.Element {
  const { compact } = props
  const crop = useAppStore(s => s.editor.editSettings.crop)
  const cropping = useAppStore(s => s.editor.activeTool === "crop")
  const flipH = useAppStore(s => s.editor.editSettings.geometry.flipH)
  const flipV = useAppStore(s => s.editor.editSettings.geometry.flipV)
  const imageAspect = useImageAspect()

  // A 90° turn. dir +1 = clockwise (right), -1 = counter-clockwise (left). The
  // crop rect is transformed alongside so it keeps framing the same content.
  const rotate = (dir: 1 | -1): void => {
    const { editor } = useAppStore.getState()
    const g = editor.editSettings.geometry
    editor.setAdjustment("geometry.orientation", nextOrientation(g.orientation, dir))
    editor.setAdjustment("crop.rect", rotateCropRect(editor.editSettings.crop.rect, dir))
    editor.commitHistory(dir === 1 ? "Rotate Right" : "Rotate Left")
  }

  const toggleFlip = (axis: "flipH" | "flipV", current: boolean): void => {
    const { editor } = useAppStore.getState()
    editor.setAdjustment(`geometry.${axis}`, !current)
    editor.commitHistory(axis === "flipH" ? "Flip Horizontal" : "Flip Vertical")
  }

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

  return (
    <div>
      {/* Enter/leave the crop tool from here — the tool rail was removed. It's a
          toggle: click again (or press Escape) to finish. */}
      <Button
        variant={cropping ? "default" : "outline"}
        size="sm"
        className="mb-2 h-7 w-full text-xs"
        onClick={() => useAppStore.getState().editor.setActiveTool(cropping ? "none" : "crop")}
      >
        <CropIcon className="h-3.5 w-3.5" aria-hidden="true" />
        {cropping ? "Done Cropping" : "Crop & Straighten"}
      </Button>
      {/* Coarse 90° rotation + flips. Rotate turns the whole frame (and carries
          the crop rect with it); flips mirror in place. */}
      <div className="mb-2 grid grid-cols-4 gap-1">
        <Button
          variant="outline"
          size="sm"
          className="h-7 px-0 text-xs"
          onClick={() => rotate(-1)}
          aria-label="Rotate left 90°"
          title="Rotate left"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="h-7 px-0 text-xs"
          onClick={() => rotate(1)}
          aria-label="Rotate right 90°"
          title="Rotate right"
        >
          <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
        <Button
          variant={flipH ? "secondary" : "outline"}
          size="sm"
          className="h-7 px-0 text-xs"
          onClick={() => toggleFlip("flipH", flipH)}
          aria-pressed={flipH}
          aria-label="Flip horizontal"
          title="Flip horizontal"
        >
          <FlipHorizontal2 className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
        <Button
          variant={flipV ? "secondary" : "outline"}
          size="sm"
          className="h-7 px-0 text-xs"
          onClick={() => toggleFlip("flipV", flipV)}
          aria-pressed={flipV}
          aria-label="Flip vertical"
          title="Flip vertical"
        >
          <FlipVertical2 className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>
      <div className="flex items-center gap-2">
        <Label htmlFor="crop-aspect-select" className="w-18 shrink-0 text-xs text-muted-foreground">
          Aspect
        </Label>
        <Select value={crop.aspectRatio} onValueChange={v => applyAspect(v as CropAspect)}>
          <SelectTrigger id="crop-aspect-select" className="h-7 flex-1 text-xs" aria-label="Crop aspect ratio">
            <SelectValue placeholder="Aspect" />
          </SelectTrigger>
          <SelectContent>
            {ASPECT_PRESETS.map(p => (
              <SelectItem key={p.value} value={p.value} className="text-xs">
                {p.label}
              </SelectItem>
            ))}
            <SelectItem value="custom" className="text-xs">
              Custom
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
            aria-label="Custom aspect width"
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
            aria-label="Custom aspect height"
          />
        </div>
      ) : null}
      <div className="mt-1.5">
        <AdjustmentSlider
          label="Angle"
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
          Constrain to image
        </Label>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <Switch
          id="crop-enabled"
          checked={crop.enabled}
          onCheckedChange={v => setSwitch("crop.enabled", v, "Crop")}
        />
        <Label htmlFor="crop-enabled" className="text-xs">
          Enable crop
        </Label>
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto h-6 px-1.5 text-xs"
          onClick={() => useAppStore.getState().editor.resetPanelSettings("crop")}
        >
          Reset Crop
        </Button>
      </div>
      <PanelCaption>
        Crop tool (R): drag inside to move, handles to resize, outside to straighten. Enter applies, Escape
        cancels.
      </PanelCaption>
    </div>
  )
}
