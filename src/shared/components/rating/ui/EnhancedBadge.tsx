import { Sparkles } from "lucide-react"
import type { EnhancementInfo } from "@/shared/entities/image-record"
import { cn } from "@/shared/helpers/cn.helper"

interface EnhancedBadgeProps {
  enhanced?: EnhancementInfo
  className?: string
}

/**
 * The badge's tooltip text.
 * @param enhanced - How the photo was enhanced.
 * @returns The label.
 */
function labelFor(enhanced: EnhancementInfo): string {
  return enhanced.type === "denoise"
    ? "Enhanced · AI Denoise"
    : `Enhanced · Super-Resolution${enhanced.scale ? ` ${enhanced.scale}×` : ""}`
}

/** Amber sparkle marking an AI-enhanced .DNG; renders nothing when absent. */
export function EnhancedBadge({ enhanced, className }: EnhancedBadgeProps) {
  if (!enhanced) return null
  const label = labelFor(enhanced)
  return <Sparkles role="img" aria-label={label} className={cn("h-3 w-3 shrink-0 text-primary", className)} />
}
