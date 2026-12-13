/** Intermediate shapes of a crop drag, used while a handle drag becomes a rect. */

/** Which sides of the rect a drag handle moves. */
export type Edges = { w: boolean; e: boolean; n: boolean; s: boolean }
/** A rect as its four side coordinates. */
export type Bounds = { x0: number; x1: number; y0: number; y1: number }
