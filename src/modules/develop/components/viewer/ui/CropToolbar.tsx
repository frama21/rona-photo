import { labelOf } from "../../../helpers/labels.helper"
import type { CropAspect, CropGuide } from "@/shared/entities/edit-settings"
import { ASPECT_PRESETS, CROP_GUIDES } from "@/core/render/constants/crop-math.constant"
import { useAppStore } from "@/app/stores"
import { Button, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/components/ui"
import { applyCropAspect, commitCrop } from "../helpers/crop-actions.helper"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../stores/editor.store"

/**
 * Floating crop toolbar rendered over the viewer stage (not inside the image
 * wrapper, so it never rotates or pans with the photo).
 */
export function CropToolbar({ imageAspect }: Readonly<{ imageAspect: number }>) {
  const t = useT()

  const aspectRatio = useEditorStore(s => s.editSettings.crop.aspectRatio)
  const cropGuide = useAppStore(s => s.ui.cropGuide)
  const setCropGuide = useAppStore(s => s.ui.setCropGuide)

  return (
    // Desktop only: on mobile the crop controls live in the bottom-sheet
    // CropPanel (one surface per tool, like every other section), so this
    // floating bar would just duplicate them and crowd the viewer.
    <div className="absolute bottom-14 left-1/2 z-30 hidden -translate-x-1/2 items-center gap-1 rounded-lg border border-panel-border bg-toolbar/90 px-2 py-1 backdrop-blur md:flex">
      <Select value={aspectRatio} onValueChange={v => applyCropAspect(v as CropAspect, imageAspect)}>
        <SelectTrigger className="h-7 w-28 text-xs" aria-label={t("common.crop-aspect-ratio")}>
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
      {/* Guide choice is a viewing preference, not part of the edit — it lives
          in the UI slice and outlives the photo you happened to crop with it. */}
      <Select value={cropGuide} onValueChange={v => setCropGuide(v as CropGuide)}>
        <SelectTrigger className="h-7 w-32 text-xs" aria-label={t("develop.crop-toolbar.crop-overlay-guide")}>
          <SelectValue placeholder={t("develop.crop-toolbar.guide")} />
        </SelectTrigger>
        <SelectContent>
          {CROP_GUIDES.map(g => (
            <SelectItem key={g.value} value={g.value} className="text-xs">
              {labelOf(t, g.label)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        variant="ghost"
        size="sm"
        className="h-7 px-2 text-xs"
        onClick={() => useEditorStore.getState().resetPanelSettings("crop")}
      >
        {t("common.reset")}
      </Button>
      <Button variant="secondary" size="sm" className="h-7 px-2 text-xs" onClick={commitCrop}>
        {t("common.done")}
      </Button>
    </div>
  )
}
