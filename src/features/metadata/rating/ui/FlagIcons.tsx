import { Flag as FlagIconSvg, FlagOff } from "lucide-react"
import type { Flag } from "@engine/domain/image-record"
import { cn } from "@shared/lib/cn"

export interface FlagIconProps {
  flag: Flag
  /** Icon box size class override; defaults to h-3 w-3. */
  className?: string
}

/** Pick / reject flag glyph; 'none' renders nothing. */
export function FlagIcon({ flag, className }: FlagIconProps) {
  if (flag === "none") return null
  if (flag === "pick") {
    return (
      <FlagIconSvg
        role="img"
        aria-label="Picked"
        className={cn("h-3 w-3 shrink-0 fill-current text-status-info", className)}
      />
    )
  }
  return (
    <FlagOff role="img" aria-label="Rejected" className={cn("h-3 w-3 shrink-0 text-status-error", className)} />
  )
}
