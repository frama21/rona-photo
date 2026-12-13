import { ImageUpscale } from "lucide-react"
import { cn } from "@/shared/helpers/cn.helpers"
import type { EnhancedBadgeProps } from "@/shared/components/rating/types/enhanced-badge.types"
import { labelFor } from "@/shared/components/rating/helpers/enhanced-badge.helpers"

/** Amber sparkle marking an AI-enhanced .DNG; renders nothing when absent. */
export function EnhancedBadge({ enhanced, className }: Readonly<EnhancedBadgeProps>) {
  if (!enhanced) return null
  const label = labelFor(enhanced)
  return (
    <ImageUpscale role="img" aria-label={label} className={cn("h-3 w-3 shrink-0 text-accent-strong", className)} />
  )
}
