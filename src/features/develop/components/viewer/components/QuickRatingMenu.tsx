import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { Flag as FlagPickIcon, FlagOff } from "lucide-react"
import { COLOR_LABELS, type ImageRecord } from "@/core/entities/image-record"
import { isHexColor } from "@/core/entities/label-color"
import { labelCss, labelName, RatingStars } from "@/shared/components/rating"
import { cn, clamp } from "@/shared/helpers"
import { Button } from "@/shared/components/ui"
import { useAppStore } from "@/app/stores"
import { useT } from "@/shared/i18n"

/**
 * Floating quick-rating panel opened by a touch long-press on the photo
 * (UID §8.4): stars, color labels and pick/reject flags for the image.
 */
export function QuickRatingMenu({
  image,
  point,
  onClose
}: Readonly<{
  image: ImageRecord
  point: { x: number; y: number }
  onClose: () => void
}>) {
  const t = useT()

  const panelRef = useRef<HTMLFieldSetElement>(null)
  const [pos, setPos] = useState(point)

  // Keep the panel fully on-screen (it renders above the press point).
  useLayoutEffect(() => {
    const el = panelRef.current
    if (!el) return
    // Opened from the on-screen button: keyboard focus moves into the menu (Escape closes it).
    el.querySelector<HTMLElement>("button")?.focus({ preventScroll: true })
    const r = el.getBoundingClientRect()
    setPos({
      x: clamp(point.x, 8 + r.width / 2, Math.max(8 + r.width / 2, window.innerWidth - 8 - r.width / 2)),
      y: clamp(point.y, r.height + 20, window.innerHeight - 8)
    })
  }, [point])

  // Dismiss on outside tap or Escape.
  useEffect(() => {
    /**
     * Closes the menu on a press outside it.
     * @param e - The pointer event.
     */
    const onPointerDown = (e: PointerEvent) => {
      const panel = panelRef.current
      if (panel && e.target instanceof Node && !panel.contains(e.target)) onClose()
    }
    /**
     * Closes the menu on Escape.
     * @param e - The keyboard event.
     */
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    window.addEventListener("pointerdown", onPointerDown, true)
    window.addEventListener("keydown", onKeyDown)
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true)
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [onClose])

  /**
   * The catalog slice, read fresh.
   * @returns The catalog state and actions.
   */
  const catalog = () => useAppStore.getState().catalog

  return (
    <fieldset
      ref={panelRef}
      aria-label={t("develop.quick-rating-menu.quick-rating")}
      className="min-w-0 fixed z-(--z-popover) flex flex-col items-stretch gap-1 rounded-lg border border-panel-border bg-toolbar p-2 shadow-lg"
      style={{ left: pos.x, top: pos.y, transform: "translate(-50%, calc(-100% - 12px))" }}
    >
      <div className="flex justify-center">
        <RatingStars rating={image.rating} onChange={r => catalog().setRating([image.id], r)} />
      </div>

      <fieldset className="min-w-0 flex items-center justify-center" aria-label={t("common.color-label-2")}>
        {/* A custom colour is not on offer here (the metadata panel has the picker), but one that is set shows and clears. */}
        {(isHexColor(image.colorLabel) ? [...COLOR_LABELS, image.colorLabel] : COLOR_LABELS).map(label => {
          const active = image.colorLabel === label
          return (
            <button
              key={label}
              type="button"
              aria-label={t("metadata.describe-photo.label", { color: labelName(label, t) })}
              aria-pressed={active}
              className="flex h-11 w-11 items-center justify-center rounded-md transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              onClick={() => catalog().setColorLabel([image.id], active ? "none" : label)}
            >
              <span
                aria-hidden="true"
                style={{ background: labelCss(label) }}
                className={cn(
                  "h-4 w-4 rounded-full",
                  active && "ring-2 ring-ring ring-offset-2 ring-offset-toolbar"
                )}
              />
            </button>
          )
        })}
      </fieldset>

      <div className="flex items-stretch gap-1">
        <Button
          type="button"
          variant={image.flag === "pick" ? "tonal" : "text"}
          size="small"
          aria-pressed={image.flag === "pick"}
          className="h-11 flex-1 gap-1.5"
          onClick={() => catalog().setFlag([image.id], image.flag === "pick" ? "none" : "pick")}
        >
          <FlagPickIcon
            aria-hidden="true"
            className={cn("h-4 w-4", image.flag === "pick" && "fill-current text-status-info")}
          />
          {t("common.pick")}
        </Button>
        <Button
          type="button"
          variant={image.flag === "reject" ? "tonal" : "text"}
          size="small"
          aria-pressed={image.flag === "reject"}
          className="h-11 flex-1 gap-1.5"
          onClick={() => catalog().setFlag([image.id], image.flag === "reject" ? "none" : "reject")}
        >
          <FlagOff aria-hidden="true" className={cn("h-4 w-4", image.flag === "reject" && "text-status-error")} />
          {t("common.reject")}
        </Button>
      </div>
    </fieldset>
  )
}
