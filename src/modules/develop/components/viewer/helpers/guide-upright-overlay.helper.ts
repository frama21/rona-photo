// ignore accidental taps

/**
 * Classify a segment as vertical or horizontal by its screen angle (~45° split).
 * @param dx - Horizontal extent.
 * @param dy - Vertical extent.
 * @returns The axis.
 */
export function axisOf(dx: number, dy: number): "vertical" | "horizontal" {
  return Math.abs(dy) >= Math.abs(dx) ? "vertical" : "horizontal"
}
