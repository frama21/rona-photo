import { Flag as FlagIconSvg, FlagOff } from "lucide-react"
import { cn } from "@/shared/helpers/cn.helper"
import { useT } from "@/shared/i18n"
import type { FlagIconProps } from "@/shared/components/rating/types/flag-icons.types"

/** Pick / reject flag glyph; 'none' renders nothing. */
export function FlagIcon({ flag, className }: Readonly<FlagIconProps>) {
  const t = useT()

  if (flag === "none") return null
  if (flag === "pick") {
    return (
      <FlagIconSvg
        role="img"
        aria-label={t("common.picked")}
        className={cn("h-3 w-3 shrink-0 fill-current text-status-info", className)}
      />
    )
  }
  return (
    <FlagOff
      role="img"
      aria-label={t("common.rejected")}
      className={cn("h-3 w-3 shrink-0 text-status-error", className)}
    />
  )
}
