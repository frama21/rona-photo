import type { EnhancementInfo } from "@/shared/entities/image-record/index"

/**
 * The badge's tooltip text.
 * @param enhanced - How the photo was enhanced.
 * @returns The label.
 */
export function labelFor(enhanced: EnhancementInfo): string {
  return enhanced.type === "denoise"
    ? "Enhanced · AI Denoise"
    : `Enhanced · Super-Resolution${enhanced.scale ? ` ${enhanced.scale}×` : ""}`
}
