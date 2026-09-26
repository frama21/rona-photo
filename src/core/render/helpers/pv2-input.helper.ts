/**
 * Renderer-side glue for RAW Process Version 2 (ADR-0022): recognising a linear source and packing the ADJUST
 * prologue's uniforms. Shared by the WebGL2 and WebGPU backends so both run the same transform.
 */

import type { LinearImage, RawColor } from "@/core/color/types/raw-color.types"
import { cameraToWorking } from "@/core/color/helpers/raw-color.helper"
import { IDENTITY_MAT3, REC2020_TO_SRGB } from "@/core/color/constants/raw-color.constant"
import { ADJUST_UNIFORM_VEC4 } from "@/core/render/constants/pv2-shaders.constant"
import type { Pv2AdjustInputs } from "@/core/render/types/pv2-input.types"
import type { EditSettings } from "@/shared/entities/edit-settings"
import { cameraProfileFor, profileUniforms } from "@/core/color/profiles/helpers/camera-profile.helper"

/**
 * Whether a renderer source is a PV2 linear RAW image (vs a bitmap or canvas).
 * @param source - The source.
 * @returns True for a linear image.
 */
export function isLinearImage(source: unknown): source is LinearImage {
  return typeof source === "object" && source !== null && (source as { kind?: unknown }).kind === "linear"
}

/**
 * The ADJUST prologue's inputs for the current source.
 * @param color - The linear source's camera colour, or null for a display-referred source.
 * @returns Mode, row-major matrices and the exposure offset (the baseline exposure) to add.
 */
export function pv2AdjustInputs(color: RawColor | null): Pv2AdjustInputs {
  if (!color) return { linear: 0, camToWork: IDENTITY_MAT3, workToOut: IDENTITY_MAT3, exposureOffset: 0 }
  return {
    linear: 1,
    camToWork: cameraToWorking(color),
    workToOut: REC2020_TO_SRGB,
    exposureOffset: color.baselineExposure
  }
}

/**
 * Allocates MODULE_ADJUST's uniform block and fills its PV2 slots (d[4].y mode, d[17..22] matrix rows, d[23..27]
 * camera profile).
 * @param color - The linear source's camera colour, or null.
 * @param profile - The photo's camera profile setting.
 * @returns The block, with the base slots left for the caller.
 */
export function newAdjustUniformBlock(
  color: RawColor | null,
  profile: EditSettings["cameraProfile"]
): { d: Float32Array; exposureOffset: number } {
  const inputs = pv2AdjustInputs(color)
  const d = new Float32Array(ADJUST_UNIFORM_VEC4 * 4)
  d[17] = inputs.linear
  d.set(packProfile(profile), 23 * 4)
  for (let r = 0; r < 3; r++) {
    d.set([...inputs.camToWork.slice(r * 3, r * 3 + 3), 0], (17 + r) * 4)
    d.set([...inputs.workToOut.slice(r * 3, r * 3 + 3), 0], (20 + r) * 4)
  }
  return { d, exposureOffset: inputs.exposureOffset }
}

/**
 * The camera-profile uniforms for a setting (ADR-0023).
 * @param profile - The photo's camera profile setting.
 * @returns The packed floats (see `profileUniforms`).
 */
export function packProfile(profile: EditSettings["cameraProfile"]): Float32Array {
  return profileUniforms(cameraProfileFor(profile.id), profile.amount / 100)
}
