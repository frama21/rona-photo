import type { CameraProfile } from "@/core/color/profiles/types/camera-profile.types"
import type { CameraProfileId } from "@/shared/entities/edit-settings"

/**
 * The bundled camera profiles (ADR-0023, made camera-neutral in ADR-0025). One global standard for every camera:
 *  - anchored photometrically, not on a camera: scene middle grey (0.18, after the camera's baseline exposure) renders
 *    to display middle grey (L* 50), so every pivot follows from its contrast and white;
 *  - shaped on pooled data from four makers with equal weight each (Canon 17, Nikon 3, Sony 7, Panasonic 1 files
 *    against their embedded JPEGs), so no single camera sets the look;
 *  - no hue sectors: the Canon-fitted green/blue corrections did not help the pooled set (mean ΔE2000 3.84 without,
 *    3.87 with). Camera-specific colour belongs to per-camera matching, not to the global profile.
 */

/** Display-linear middle grey (L* 50) every bundled curve maps scene 0.18 to. */
export const DISPLAY_MID_GREY = 0.1842

/** "LUMEN Color": the default global look. */
export const LUMEN_COLOR: CameraProfile = {
  id: "lumen-color",
  version: 2,
  curve: { contrast: 1.426, pivot: 0.5576, white: 1.108 },
  saturation: 0.962,
  sectors: [],
  protect: { center: 0, width: 0 }
}

/** "LUMEN Neutral": the same middle grey with a flatter curve and softer colour, for grading. */
export const LUMEN_NEUTRAL: CameraProfile = {
  id: "lumen-neutral",
  version: 2,
  curve: { contrast: 1.2, pivot: 0.685, white: 1.1 },
  saturation: 0.9,
  sectors: [],
  protect: { center: 0, width: 0 }
}

/** "Linear": no curve and no look — the scene-linear rendering (expert/debug). */
export const LINEAR_PROFILE: CameraProfile = {
  id: "linear",
  version: 1,
  curve: null,
  saturation: 1,
  sectors: [],
  protect: { center: 0, width: 0 }
}

/** Profiles by id. */
export const CAMERA_PROFILES: Readonly<Record<CameraProfileId, CameraProfile>> = {
  "lumen-color": LUMEN_COLOR,
  "lumen-neutral": LUMEN_NEUTRAL,
  linear: LINEAR_PROFILE
}

/** Number of floats in the packed profile uniform block (5 vec4: curve, look, 2 sectors, gates). */
export const PROFILE_UNIFORM_FLOATS = 20
