import type { ExportSettings } from "@/shared/entities/preset/index"

/** Output sharpening offsets (PRD FR-EXP-002 Sharpen For). */
export const OUTPUT_SHARPEN: Record<ExportSettings["sharpenFor"], number> = {
  none: 0,
  screen: 25,
  matte: 40,
  glossy: 50
}
