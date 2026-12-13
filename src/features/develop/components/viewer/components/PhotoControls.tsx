/**
 * Previous, next and rating on the canvas (SRS-CTL-015, WCAG 2.5.1): the pill at the bottom left is always there. With a
 * fine pointer there are also two round previous/next buttons at the middle of the canvas edges (design guide,
 * CanvasToolbar), a second path.
 */
import { useShortcutKey } from "@/shared/components/shortcut-key"
import { ChevronLeft, ChevronRight, Star } from "lucide-react"
import { Button, IconTooltip } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "@/features/develop/stores/editor.store"
import { navigateBy } from "../helpers/navigate-by.helpers"

export function PhotoControls({ onRate }: Readonly<{ onRate: (anchor: { x: number; y: number }) => void }>) {
  const t = useT()
  const prevKey = useShortcutKey("prevImage")
  const nextKey = useShortcutKey("nextImage")
  // The round edge buttons (a second path) step aside while a canvas tool (Crop, Heal, masks) uses the edges for its handles.
  const toolActive = useEditorStore(s => s.activeTool !== "none")
  return (
    <>
      {toolActive ? null : (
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
      )}
      {/* The always-present pill (touch alternatives to swiping and long-pressing, SRS-CTL-015): previous, next, rating. */}
      <div className="absolute bottom-3 left-3 z-(--z-panel) flex h-10 items-center gap-1 rounded-lg border border-border bg-surface-2 p-1 shadow-e1">
        <IconTooltip label={t("develop.photo-controls.previous")} kbd={prevKey} side="top">
          <Button
            variant="text"
            size="small"
            label={t("develop.photo-controls.previous")}
            onClick={() => navigateBy(-1)}
            icon={<ChevronLeft aria-hidden="true" />}
          />
        </IconTooltip>
        <IconTooltip label={t("develop.photo-controls.next")} kbd={nextKey} side="top">
          <Button
            variant="text"
            size="small"
            label={t("develop.photo-controls.next")}
            onClick={() => navigateBy(1)}
            icon={<ChevronRight aria-hidden="true" />}
          />
        </IconTooltip>
        <IconTooltip label={t("develop.photo-controls.rate")} side="top">
          <Button
            variant="text"
            size="small"
            label={t("develop.photo-controls.rate")}
            onClick={e => {
              const r = e.currentTarget.getBoundingClientRect()
              onRate({ x: r.left + r.width / 2, y: r.top })
            }}
            icon={<Star aria-hidden="true" />}
          />
        </IconTooltip>
      </div>
    </>
  )
}
