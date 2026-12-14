/**
 * Algorithmic horizon detection for Auto Upright (PRD FR-AI-006).
 *
 * Grayscale → Sobel gradients → orientation histogram of strong,
 * near-horizontal edges → dominant angle. No ML model involved.
 */

export interface HorizonResult {
  /** Detected horizon tilt in degrees; rotate the image by -angle to level it. */
  angle: number
  /** Share of edge energy agreeing with the peak orientation (0..1). */
  confidence: number
}
