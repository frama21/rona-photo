import type { CameraProfileId } from "@/shared/entities/edit-settings"

/** Base tone curve: a Hill function `y = white · xᵃ / (xᵃ + pivotᵃ)` on scene-linear input (baseline included). */
export interface ProfileCurve {
  /** Slope in log-log at the pivot (contrast). */
  contrast: number
  /** Input where the curve reaches half of `white`. */
  pivot: number
  /** Asymptote; output is clipped at 1. */
  white: number
}

/** A hue sector of the look: hue in degrees of the opponent plane around grey (0 red, 120 green, 240 blue). */
export interface ProfileSector {
  center: number
  /** Gaussian width in degrees. */
  width: number
  /** Hue rotation at the centre, degrees. */
  hueShift: number
  /** Saturation multiplier at the centre. */
  saturation: number
  /** Relative chroma below which the sector does nothing (0 = always on). */
  minChroma: number
}

/** A bundled camera profile: static, versioned data (ADR-0023). */
export interface CameraProfile {
  id: CameraProfileId
  /** Bumped whenever the data changes the rendered look. */
  version: number
  /** Null for the linear profile (no curve). */
  curve: ProfileCurve | null
  /** Global saturation multiplier after the curve. */
  saturation: number
  /** Up to two hue sectors (the shader has two slots). */
  sectors: readonly ProfileSector[]
  /** Hue range the sectors must not touch (skin), as centre and width in degrees; width 0 = none. */
  protect: { center: number; width: number }
}
