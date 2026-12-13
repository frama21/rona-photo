import { Star } from "lucide-react"
import type { Rating } from "@/shared/entities/image-record"
import { cn } from "@/shared/helpers/cn.helpers"
import { useT } from "@/shared/i18n"
import type { RatingStarsProps } from "@/shared/components/rating/types/rating-stars.types"
import { STARS } from "@/shared/components/rating/constants/rating-stars.constants"

/**
 * Star rating control (PRD L2). Click star n to set rating n; clicking the
 * current rating again clears it to 0.
 */
export function RatingStars({
  rating,
  onChange,
  size = "md",
  readOnly = false,
  plain = false
}: Readonly<RatingStarsProps>) {
  const t = useT()

  const iconClass = size === "sm" ? "h-3 w-3" : "h-4 w-4"
  const interactive = !readOnly && onChange != null

  if (!interactive) {
    return (
      <span
        className="inline-flex items-center gap-px"
        role="img"
        aria-label={t("metadata.rating-stars.of-five", { rating })}
      >
        {STARS.map(n => (
          <Star
            key={n}
            aria-hidden
            className={cn(
              iconClass,
              n <= rating
                ? cn("fill-current", plain ? "text-foreground" : "text-rating-star")
                : "text-muted-foreground/40"
            )}
          />
        ))}
      </span>
    )
  }

  return (
    <span // NOSONAR: <fieldset> would add UA border/padding/min-width to an inline star row
      className="inline-flex items-center"
      role="group"
      aria-label={t("metadata.rating-stars.set-rating")}
    >
      {STARS.map(n => (
        <button
          key={n}
          type="button"
          aria-label={t("metadata.rating-stars.rate", { count: n })}
          aria-pressed={n <= rating}
          className={cn(
            "relative inline-flex size-6 items-center justify-center rounded-sm transition-[color,scale] pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-2.5 duration-(--dur-base) ease-out active:scale-125 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
            plain ? "hover:text-foreground" : "hover:text-rating-star",
            n <= rating ? (plain ? "text-foreground" : "text-rating-star") : "text-muted-foreground/40"
          )}
          onClick={e => {
            e.stopPropagation()
            onChange((n === rating ? 0 : n) as Rating)
          }}
        >
          <Star aria-hidden className={cn(iconClass, n <= rating && "fill-current")} />
        </button>
      ))}
    </span>
  )
}
