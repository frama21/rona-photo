import type { HALO_PASSES } from "@/core/export/constants/halo.constants"

/** A render pass that a tile halo accounts for. */
export type HaloPass = (typeof HALO_PASSES)[number]
