import type { EnhancementInfo } from "@/shared/entities/image-record/index"

/**
 * The badge's tooltip text.
 * @param enhanced - How the photo was enhanced.
 * @returns The label.
 */
export function labelFor(enhanced: EnhancementInfo): string {
  if (enhanced.type === "denoise") return "Enhanced · AI Denoise"
  const scale = enhanced.scale ? ` ${enhanced.scale}×` : ""
  return `Enhanced · Super-Resolution${scale}`
}
