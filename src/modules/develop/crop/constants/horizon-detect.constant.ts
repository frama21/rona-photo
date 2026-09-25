import type { HorizonResult } from "@/modules/develop/crop/types/horizon-detect.types"

/** Only edges within this many degrees of horizontal are considered. */
export const MAX_TILT_DEG = 20

export const BIN_SIZE_DEG = 0.25

export const BIN_COUNT = Math.round((2 * MAX_TILT_DEG) / BIN_SIZE_DEG) + 1

export const SMOOTH_RADIUS = 2

/** Floor for the adaptive gradient-magnitude threshold. */
export const MIN_MAGNITUDE = 60

/** Fraction of strongest-gradient pixels kept by the adaptive threshold. */
export const TOP_FRACTION = 0.05

export const NO_HORIZON: HorizonResult = { angle: 0, confidence: 0 }
