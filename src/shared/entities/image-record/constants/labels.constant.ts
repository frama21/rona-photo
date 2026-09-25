import type { ColorLabel } from "@/shared/entities/image-record/types/image-record.types"

/** The five assignable colour labels ("none" is the absence of one). The single list: import, seeding and UI derive from it. */
export const COLOR_LABELS: readonly Exclude<ColorLabel, "none">[] = ["red", "yellow", "green", "blue", "purple"]
