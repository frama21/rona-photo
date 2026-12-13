import type { CurveChannel } from "../types/edit-settings.types"

/** Samples of the baked tone-curve table the render passes interpolate (64 keep it a uniform array, ADR-0052). */
export const CURVE_SAMPLES = 64

/** Most points one point curve may hold. */
export const CURVE_MAX_POINTS = 16

/** Smallest input gap between two neighbouring points. */
export const CURVE_MIN_GAP = 0.01

/** The point-curve channels, in the order the editor shows them. */
export const CURVE_CHANNELS: readonly CurveChannel[] = ["rgb", "red", "green", "blue"]

/** How far a parametric region at ±100 moves its centre (fraction of full scale). */
export const PARAMETRIC_STRENGTH = 0.15

/** The smallest distance between two parametric split points, in percent. */
export const SPLIT_MIN_GAP = 5
