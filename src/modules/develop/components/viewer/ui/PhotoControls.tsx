/**
 * Visible alternatives to the touch gestures (SRS-CTL-015, WCAG 2.5.1): previous/next photo instead of swiping, and a
 * rating/label/flag button instead of the long-press menu. Bottom-left of the viewer, mirroring the zoom controls.
 */
import { useShortcutKey } from "@/shared/components/shortcut-key"
import { ChevronLeft, ChevronRight, Star } from "lucide-react"
import { Button, IconTooltip } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { navigateBy } from "../helpers/navigate-by.helper"

export function PhotoControls({ onRate }: Readonly<{ onRate: (anchor: { x: number; y: number }) => void }>) {
  const t = useT()
  const prevKey = useShortcutKey("prevImage")
  const nextKey = useShortcutKey("nextImage")
  return (
    <div className="absolute bottom-3 left-3 z-(--z-panel) flex items-center gap-1 rounded-md border border-panel-border bg-toolbar px-2 py-1">
      <IconTooltip label={t("develop.photo-controls.previous")} kbd={prevKey} side="top">
        <Button
          variant="text"
          size="small"
          className="h-7 w-7"
          label={t("develop.photo-controls.previous")}
          onClick={() => navigateBy(-1)}
          icon={<ChevronLeft aria-hidden="true" />}
        />
      </IconTooltip>
      <IconTooltip label={t("develop.photo-controls.next")} kbd={nextKey} side="top">
        <Button
          variant="text"
          size="small"
          className="h-7 w-7"
          label={t("develop.photo-controls.next")}
          onClick={() => navigateBy(1)}
          icon={<ChevronRight aria-hidden="true" />}
        />
      </IconTooltip>
      <IconTooltip label={t("develop.photo-controls.rate")} side="top">
        <Button
          variant="text"
          size="small"
          className="h-7 w-7"
          label={t("develop.photo-controls.rate")}
          onClick={e => {
            const r = e.currentTarget.getBoundingClientRect()
            onRate({ x: r.left + r.width / 2, y: r.top })
          }}
          icon={<Star aria-hidden="true" />}
        />
      </IconTooltip>
    </div>
  )
}
