import type { ZONES } from "../constants"

/** A Color Grading wheel: the three tonal zones and Global. */
export type GradingZone = (typeof ZONES)[number]["key"]
