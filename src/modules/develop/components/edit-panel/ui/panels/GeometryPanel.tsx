import { labelOf } from "../../../../helpers/labels.helper"
import { useState } from "react"
import { FlipHorizontal2, FlipVertical2, Loader2 } from "lucide-react"
import { cn } from "@/shared/helpers/cn.helper"
import { useAppStore } from "@/app/stores"
import type { ParamMeta } from "@/shared/entities/edit-settings"
import { detectHorizonAngle } from "../../../../crop"
import { loadEditBitmap } from "@/shared/services/catalog"
import { samplePixels } from "@/core/render/helpers/histogram.helper"
import {
  Button,
  CHIP_CLASS,
  ToggleGroup,
  ToggleGroupItem,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  toast
} from "@/shared/components/ui"
import { AdjustmentSlider } from "../AdjustmentSlider"
import { PanelActions, PanelCaption, ResetPanelButton } from "./PanelChrome"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../../stores/editor.store"

/**
 * Slider metadata.
 * @param label - The label.
 * @param min - Minimum.
 * @param max - Maximum.
 * @param defaultValue - Default value.
 * @param step - Step.
 * @param decimals - Decimals shown.
 * @returns The metadata.
 */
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

/**
 * Loads the active image and returns downsampled pixels for horizon analysis.
 * @returns The pixels, or null.
 */
async function sampleForUpright(): Promise<ImageData | null> {
  const s = useAppStore.getState()
  const id = useEditorStore.getState().editingImageId ?? s.catalog.activeImageId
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

export function GeometryPanel({ compact = false }: { compact?: boolean } = {}): React.JSX.Element {
  const t = useT()

  const upright = useEditorStore(s => s.editSettings.geometry.upright)
  const flipH = useEditorStore(s => s.editSettings.geometry.flipH)
  const flipV = useEditorStore(s => s.editSettings.geometry.flipV)

  const [uprightBusy, setUprightBusy] = useState<"auto" | "level" | null>(null)

  /**
   * Runs Auto (level and keystone) or Level upright on the photo.
   * @param mode - `auto` or `level`.
   */
  const runAutoUpright = async (mode: "auto" | "level"): Promise<void> => {
    setUprightBusy(mode)
    try {
      const imageData = await sampleForUpright()
      if (!imageData) {
        toast({
          type: "warning",
          title: t("develop.geometry-panel.auto-upright-unavailable"),
          description: t("common.could-not-load")
        })
        return
      }
      const { angle, confidence } = detectHorizonAngle(imageData)
      const editor = useEditorStore.getState()
      const rotate = editor.editSettings.geometry.rotate
      const next = Math.max(-45, Math.min(45, Math.round((rotate - angle) * 10) / 10))
      editor.setAdjustment("geometry.rotate", next)
      editor.setAdjustment("geometry.upright", mode)
      editor.commitHistory("Auto Upright")
      if (confidence < 0.15) {
        toast({
          type: "warning",
          title: t("develop.geometry-panel.horizon-unclear-adjust-manually"),
          description: t("develop.geometry-panel.detected-low-confidence", { angle: angle.toFixed(1) })
        })
      } else {
        toast({
          type: "info",
          title: t("develop.geometry-panel.auto-upright"),
          description: t("develop.geometry-panel.corrected-horizon", { angle: angle.toFixed(1) })
        })
      }
    } catch {
      toast({ type: "error", title: t("develop.geometry-panel.auto-upright-failed") })
    } finally {
      setUprightBusy(null)
    }
  }

  /**
   * Switches the Upright mode: Off resets it, Guided arms the guide tool, the rest run the analysis.
   * @param v - The chosen mode.
   */
  const setUpright = (v: string): void => {
    if (!v || uprightBusy) return
    if (v === "off") {
      const editor = useEditorStore.getState()
      editor.setAdjustment("geometry.upright", "off")
      editor.commitHistory("Upright off")
      return
    }
    if (v === "auto" || v === "level") void runAutoUpright(v)
    if (v === "guided") {
      // Arm the on-canvas guide-drawing tool; the overlay solves and commits.
      useEditorStore.getState().setActiveTool("guided-upright")
    }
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
  }

  /**
   * One geometry slider row.
   * @param key - The geometry field.
   * @param label - The translated label.
   * @param m - The slider's range and step.
   * @returns The slider.
   */
  const slider = (key: string, label: string, m: ParamMeta) => (
    <AdjustmentSlider key={key} label={label} path={`geometry.${key}`} meta={m} />
  )

  // Mobile, Lightroom-style: one row of Upright chips with the reset beside them, then the sliders in Lightroom's order.
  // No Full (not implemented yet: a disabled control would mislead) and no flips (Crop already has them).
  if (compact) {
    return (
      <div>
        <div
          role="group"
          aria-label={t("develop.geometry-panel.upright-mode")}
          className="mb-1 flex items-center gap-1"
        >
          <div className="no-scrollbar -mx-1 flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1 py-0.5">
            {UPRIGHT_MODES.filter(m => !m.disabled).map(m => (
              <button
                key={m.value}
                type="button"
                aria-pressed={upright === m.value}
                data-active={upright === m.value ? "" : undefined}
                disabled={uprightBusy !== null}
                className={cn(CHIP_CLASS, "inline-flex items-center gap-1 active:scale-95 disabled:opacity-60")}
                onClick={() => setUpright(m.value)}
              >
                {uprightBusy === m.value && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
                {labelOf(t, m.label)}
              </button>
            ))}
          </div>
          <ResetPanelButton panel="geometry" className="shrink-0 pointer-coarse:size-8" />
        </div>
        <div className="animate-sub-in">
          {slider("vertical", t("develop.geometry-panel.vertical"), meta("Vertical", -100, 100))}
          {slider("horizontal", t("develop.geometry-panel.horizontal"), meta("Horizontal", -100, 100))}
          {slider("rotate", t("develop.geometry-panel.rotate"), meta("Rotate", -45, 45, 0, 0.1, 1))}
          {slider("aspect", t("common.aspect"), meta("Aspect", -100, 100))}
          {slider("scale", t("common.scale"), meta("Scale", 50, 150, 100))}
          {slider("xOffset", t("develop.geometry-panel.x-offset"), meta("X Offset", -100, 100))}
          {slider("yOffset", t("develop.geometry-panel.y-offset"), meta("Y Offset", -100, 100))}
        </div>
      </div>
    )
  }

  return (
    <div>
      <PanelActions panel="geometry" />
      <ToggleGroup
        type="single"
        value={upright}
        onValueChange={setUpright}
        className="mb-1 grid w-full grid-cols-5 gap-1"
        aria-label={t("develop.geometry-panel.upright-mode")}
      >
        {UPRIGHT_MODES.map(m =>
          m.disabled ? (
            <Tooltip key={m.value}>
              <TooltipTrigger
                render={
                  <span className="w-full">
                    <ToggleGroupItem value={m.value} disabled className="h-7 w-full px-1 text-xs">
                      {labelOf(t, m.label)}
                    </ToggleGroupItem>
                  </span>
                }
              />
              <TooltipContent side="left" className="max-w-52 text-xs">
                {t("develop.geometry-panel.perspective-estimation-planned")}
              </TooltipContent>
            </Tooltip>
          ) : (
            <ToggleGroupItem
              key={m.value}
              value={m.value}
              disabled={uprightBusy !== null}
              className="h-7 px-1 text-xs"
            >
              {labelOf(t, m.label)}
            </ToggleGroupItem>
          )
        )}
      </ToggleGroup>
      <PanelCaption>{t("develop.geometry-panel.auto-and-level-detect")}</PanelCaption>
      <div className="mt-2">
        <AdjustmentSlider
          label={t("develop.geometry-panel.rotate")}
          path="geometry.rotate"
          meta={meta("Rotate", -45, 45, 0, 0.1, 1)}
        />
        <AdjustmentSlider
          label={t("develop.geometry-panel.vertical")}
          path="geometry.vertical"
          meta={meta("Vertical", -100, 100)}
        />
        <AdjustmentSlider
          label={t("develop.geometry-panel.horizontal")}
          path="geometry.horizontal"
          meta={meta("Horizontal", -100, 100)}
        />
        <AdjustmentSlider label={t("common.scale")} path="geometry.scale" meta={meta("Scale", 50, 150, 100)} />
        <AdjustmentSlider
          label={t("develop.geometry-panel.x-offset")}
          path="geometry.xOffset"
          meta={meta("X Offset", -100, 100)}
        />
        <AdjustmentSlider
          label={t("develop.geometry-panel.y-offset")}
          path="geometry.yOffset"
          meta={meta("Y Offset", -100, 100)}
        />
        <AdjustmentSlider label={t("common.aspect")} path="geometry.aspect" meta={meta("Aspect", -100, 100)} />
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
          {t("develop.geometry-panel.flip-h")}
        </Button>
        <Button
          variant={flipV ? "secondary" : "outline"}
          size="sm"
          className="h-7 flex-1 text-xs"
          onClick={() => toggleFlip("flipV", flipV)}
          aria-pressed={flipV}
        >
          <FlipVertical2 className="h-3.5 w-3.5" aria-hidden="true" />
          {t("develop.geometry-panel.flip-v")}
        </Button>
      </div>
    </div>
  )
}
