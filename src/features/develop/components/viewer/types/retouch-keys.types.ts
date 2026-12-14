import type { RetouchSpot } from "@/shared/entities/edit-settings"

export type SpotField = "x" | "y" | "offsetX" | "offsetY"

export type SpotRing = "dst" | "src"

export type SpotPatch = Partial<Pick<RetouchSpot, "dstX" | "dstY" | "srcX" | "srcY">>
