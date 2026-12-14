import type { ColorLabel } from "@/shared/entities/image-record"

export interface ColorLabelDotProps {
  label: ColorLabel
  /** Diameter in px (default 8). */
  size?: number
}
