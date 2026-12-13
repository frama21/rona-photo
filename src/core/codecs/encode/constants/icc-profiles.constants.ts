import type { Space } from "@/core/codecs/encode/types/icc-profiles.types"

/** D50-adapted primary colorant XYZ (columns sum to D50 white). */
export const PRIMARIES: Record<
  Space,
  { r: [number, number, number]; g: [number, number, number]; b: [number, number, number] }
> = {
  "adobe-rgb": {
    r: [0.60974, 0.31111, 0.01947],
    g: [0.20528, 0.62567, 0.06087],
    b: [0.14919, 0.06322, 0.74457]
  },
  "display-p3": {
    r: [0.51512, 0.24119, -0.00105],
    g: [0.29198, 0.69225, 0.04189],
    b: [0.1571, 0.06657, 0.78407]
  }
}

export const D50: [number, number, number] = [0.9642, 1.0, 0.8249]

export const ADOBE_GAMMA = 2.19921875
