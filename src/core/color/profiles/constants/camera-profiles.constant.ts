/**
 * The bundled camera profiles (ADR-0023). Same data for every camera; per-camera colour comes from the file's matrix.
 * Tuned on 101 Canon EOS 550D CR2 against their embedded JPEGs (Batch 3): the curve is a least-squares fit of the
 * camera's median tone response (RMS 3.3/255 in sRGB), pivot doubled because PV2's +1 EV baseline precedes it.
 */

import type { CameraProfile } from "@/core/color/profiles/types/camera-profile.types"
import type { CameraProfileId } from "@/shared/entities/edit-settings"

/** "LUMEN Color": the default, close to the camera's own rendering. */
export const LUMEN_COLOR: CameraProfile = {
  id: "lumen-color",
  version: 1,
  curve: { contrast: 1.45, pivot: 0.3896, white: 1.051 },
  saturation: 0.85,
  sectors: [
    // Foliage: the matrix leaves greens duller and slightly cyan vs the camera (chroma 0.82×, +8° hue).
    { center: 95, width: 30, hueShift: -10, saturation: 1.3, minChroma: 0 },
    // Guard against the blue→purple drift of saturated blues (skies); low-chroma blue shadows are left alone.
    { center: 235, width: 20, hueShift: -5, saturation: 1, minChroma: 0.5 }
  ],
  protect: { center: 35, width: 15 }
}

/** "LUMEN Neutral": the same midtone level with a flatter curve and softer colour, for grading. */
export const LUMEN_NEUTRAL: CameraProfile = {
  id: "lumen-neutral",
  version: 1,
  curve: { contrast: 1.2, pivot: 0.5164, white: 1.1 },
  saturation: 0.8,
  sectors: [{ center: 235, width: 20, hueShift: -5, saturation: 1, minChroma: 0.5 }],
  protect: { center: 35, width: 15 }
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
