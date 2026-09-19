import { useState } from "react"
import { FlipHorizontal2, FlipVertical2 } from "lucide-react"
import { useAppStore } from "@shared/store"
import type { ParamMeta } from "@engine/domain/edit-settings"
import { detectHorizonAngle } from "../../../crop"
import { loadEditBitmap } from "@features/catalog"
import { samplePixels } from "@engine/render/histogram"
import { Button, ToggleGroup, ToggleGroupItem, Tooltip, TooltipContent, TooltipTrigger, toast } from "@shared/ui"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { PanelActions, PanelCaption } from "./PanelChrome"

function meta(label: string, min: number, max: number, defaultValue = 0, step = 1, decimals = 0): ParamMeta {
  return { label, min, max, step, decimals, defaultValue }
}

const UPRIGHT_MODES = [
  { value: "off", label: "Off", disabled: false },
  { value: "auto", label: "Auto", disabled: false },
  { value: "level", label: "Level", disabled: false },
  { value: "guided", label: "Guided", disabled: false },
  { value: "full", label: "Full", disabled: true }
] as const

/** Loads the active image and returns downsampled pixels for horizon analysis. */
async function sampleForUpright(): Promise<ImageData | null> {
  const s = useAppStore.getState()
  const id = s.editor.editingImageId ?? s.catalog.activeImageId
  if (!id) return null
  const image = s.catalog.images.find(img => img.id === id)
  if (!image) return null

  const bitmap = await loadEditBitmap(image)
  if (!bitmap) return null

  const canvas = document.createElement("canvas")
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext("2d")
  if (!ctx) return null
  ctx.drawImage(bitmap, 0, 0)
  return samplePixels(canvas, 512)
}

export function GeometryPanel(props: { compact?: boolean }): React.JSX.Element {
  const { compact } = props
  const upright = useAppStore(s => s.editor.editSettings.geometry.upright)
  const flipH = useAppStore(s => s.editor.editSettings.geometry.flipH)
  const flipV = useAppStore(s => s.editor.editSettings.geometry.flipV)

  const [uprightBusy, setUprightBusy] = useState(false)

  const runAutoUpright = async (mode: "auto" | "level"): Promise<void> => {
    setUprightBusy(true)
    try {
      const imageData = await sampleForUpright()
      if (!imageData) {
        toast({
          type: "warning",
          title: "Auto Upright unavailable",
          description: "Could not load image pixels."
        })
        return
      }
      const { angle, confidence } = detectHorizonAngle(imageData)
      const { editor } = useAppStore.getState()
      const rotate = editor.editSettings.geometry.rotate
      const next = Math.max(-45, Math.min(45, Math.round((rotate - angle) * 10) / 10))
      editor.setAdjustment("geometry.rotate", next)
      editor.setAdjustment("geometry.upright", mode)
      editor.commitHistory("Auto Upright")
      if (confidence < 0.15) {
        toast({
          type: "warning",
          title: "Horizon unclear — adjust manually",
          description: `Detected ${angle.toFixed(1)}° tilt at low confidence.`
        })
      } else {
        toast({
          type: "info",
          title: "Auto Upright",
          description: `Corrected ${angle.toFixed(1)}° horizon tilt.`
        })
      }
    } catch {
      toast({ type: "error", title: "Auto Upright failed" })
    } finally {
      setUprightBusy(false)
    }
  }

  const setUpright = (v: string): void => {
    if (!v || uprightBusy) return
    if (v === "off") {
      const { editor } = useAppStore.getState()
      editor.setAdjustment("geometry.upright", "off")
      editor.commitHistory("Upright off")
      return
    }
    if (v === "auto" || v === "level") void runAutoUpright(v)
    if (v === "guided") {
      // Arm the on-canvas guide-drawing tool; the overlay solves and commits.
      useAppStore.getState().editor.setActiveTool("guided-upright")
    }
  }

  const toggleFlip = (axis: "flipH" | "flipV", current: boolean): void => {
    const { editor } = useAppStore.getState()
    editor.setAdjustment(`geometry.${axis}`, !current)
    editor.commitHistory(axis === "flipH" ? "Flip Horizontal" : "Flip Vertical")
  }

  return (
    <div>
      <PanelActions panel="geometry" />
      <ToggleGroup
        type="single"
        value={upright}
        onValueChange={setUpright}
        className="mb-1 grid w-full grid-cols-5 gap-1"
        aria-label="Upright mode"
      >
        {UPRIGHT_MODES.map(m =>
          m.disabled ? (
            <Tooltip key={m.value}>
              <TooltipTrigger
                render={
                  <span className="w-full">
                    <ToggleGroupItem value={m.value} disabled className="h-7 w-full px-1 text-xs">
                      {m.label}
                    </ToggleGroupItem>
                  </span>
                }
              />
              <TooltipContent side="left" className="max-w-52 text-xs">
                Perspective estimation planned
              </TooltipContent>
            </Tooltip>
          ) : (
            <ToggleGroupItem key={m.value} value={m.value} disabled={uprightBusy} className="h-7 px-1 text-xs">
              {m.label}
            </ToggleGroupItem>
          )
        )}
      </ToggleGroup>
      <PanelCaption>
        Auto and Level detect the horizon from image edges. Guided lets you draw 2–4 lines for perspective
        correction. Full auto-perspective is planned.
      </PanelCaption>
      <div className="mt-2">
        <AdjustmentSlider
          label="Rotate"
          path="geometry.rotate"
          meta={meta("Rotate", -45, 45, 0, 0.1, 1)}
          compact={compact}
        />
        <AdjustmentSlider
          label="Vertical"
          path="geometry.vertical"
          meta={meta("Vertical", -100, 100)}
          compact={compact}
        />
        <AdjustmentSlider
          label="Horizontal"
          path="geometry.horizontal"
          meta={meta("Horizontal", -100, 100)}
          compact={compact}
        />
        <AdjustmentSlider
          label="Scale"
          path="geometry.scale"
          meta={meta("Scale", 50, 150, 100)}
          compact={compact}
        />
        <AdjustmentSlider
          label="X Offset"
          path="geometry.xOffset"
          meta={meta("X Offset", -100, 100)}
          compact={compact}
        />
        <AdjustmentSlider
          label="Y Offset"
          path="geometry.yOffset"
          meta={meta("Y Offset", -100, 100)}
          compact={compact}
        />
        <AdjustmentSlider
          label="Aspect"
          path="geometry.aspect"
          meta={meta("Aspect", -100, 100)}
          compact={compact}
        />
      </div>
      <div className="mt-2 flex gap-1.5">
        <Button
          variant={flipH ? "secondary" : "outline"}
          size="sm"
          className="h-7 flex-1 text-xs"
          onClick={() => toggleFlip("flipH", flipH)}
          aria-pressed={flipH}
        >
          <FlipHorizontal2 className="h-3.5 w-3.5" aria-hidden="true" />
          Flip H
        </Button>
        <Button
          variant={flipV ? "secondary" : "outline"}
          size="sm"
          className="h-7 flex-1 text-xs"
          onClick={() => toggleFlip("flipV", flipV)}
          aria-pressed={flipV}
        >
          <FlipVertical2 className="h-3.5 w-3.5" aria-hidden="true" />
          Flip V
        </Button>
      </div>
    </div>
  )
}
