/**
 * Previous and next photo for a fine pointer (design guide, CanvasToolbar): two round buttons at the middle of the
 * canvas edges. On a touch screen the photo changes by swiping and the phone's action bar; rating is in the Info
 * panel's catalog group, the shortcuts (Shift+1…5) and the photo menu.
 */
import { useShortcutKey } from "@/shared/components/shortcut-key"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { Button, IconTooltip } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "@/modules/develop/stores/editor.store"
import { navigateBy } from "../helpers/navigate-by.helper"

export function PhotoControls() {
  const t = useT()
  const prevKey = useShortcutKey("prevImage")
  const nextKey = useShortcutKey("nextImage")
  // A canvas tool (Crop, Heal, masks) uses the edges for its handles: the buttons step aside while one is on.
  const toolActive = useEditorStore(s => s.activeTool !== "none")
  if (toolActive) return null
  return (
    <div className="hidden pointer-fine:block">
      <IconTooltip label={t("develop.photo-controls.previous")} kbd={prevKey} side="right">
        <Button
          variant="tonal"
          size="regular"
          className="absolute top-1/2 left-3 z-(--z-panel) -translate-y-1/2"
          label={t("develop.photo-controls.previous")}
          onClick={() => navigateBy(-1)}
          icon={<ChevronLeft aria-hidden="true" />}
        />
      </IconTooltip>
      <IconTooltip label={t("develop.photo-controls.next")} kbd={nextKey} side="left">
        <Button
          variant="tonal"
          size="regular"
          className="absolute top-1/2 right-3 z-(--z-panel) -translate-y-1/2"
          label={t("develop.photo-controls.next")}
          onClick={() => navigateBy(1)}
          icon={<ChevronRight aria-hidden="true" />}
        />
      </IconTooltip>
    </div>
  )
}
