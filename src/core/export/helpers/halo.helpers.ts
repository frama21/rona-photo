import type { EditSettings } from "@/shared/entities/edit-settings"
import { BLUR_REACH_PX, HALO_PASSES, HALO_SAFETY_PX } from "@/core/export/constants/halo.constants"
import type { HaloPass } from "@/core/export/types/halo.types"
import { scaledReach } from "@/core/render/helpers/detail-scale.helpers"

/**
 * How far (output pixels) one pass reads intermediate pixels around the pixel it writes. Passes that sample only the
 * source (covered by the tile's source region) or full-frame textures (masks, LUT) reach 0.
 * @param pass - The pass.
 * @param settings - The develop settings (sharpening radius).
 * @param detailScale - Scale of the detail parameters (ADR-0049): blur and sharpening reach grow with it.
 * @returns The reach in output pixels.
 */
export function haloForPass(pass: HaloPass, settings: EditSettings, detailScale = 1): number {
  switch (pass) {
    case "GEOMETRY": // reads the source, not an intermediate
    case "ADJUST":
    case "COVERAGE": // mask shapes and bitmaps are sampled in full-frame coordinates
    case "MASK":
    case "COPY":
      return 0
    case "BLUR":
      return scaledReach(BLUR_REACH_PX, detailScale)
    case "FINISH": // sharpening's 4-neighbour ring, plus its bilinear sample
      return scaledReach(Math.ceil(Math.max(0, settings.sharpening.radius)), detailScale) + 1
  }
}

/**
 * The halo for a job: the widest reach of any pass (blur and sharpening both read the same input, so reaches do not
 * add), plus a safety margin, rounded up to even so tiles stay aligned with the half-resolution blur grid.
 * @param settings - The develop settings of the photo.
 * @param detailScale - Scale of the detail parameters (ADR-0049).
 * @returns The halo in output pixels.
 */
export function computeHaloPx(settings: EditSettings, detailScale = 1): number {
  const reach = Math.max(...HALO_PASSES.map(p => haloForPass(p, settings, detailScale)))
  const halo = reach + HALO_SAFETY_PX
  return halo + (halo % 2)
}
