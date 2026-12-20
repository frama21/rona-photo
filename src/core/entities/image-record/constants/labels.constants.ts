import type { PresetLabel } from "@/core/entities/label-color"

/**
 * The five named colour labels ("none" is the absence of one; a custom hex colour is not in the list). The single
 * list: import, seeding and the swatches in the UI derive from it.
 */
export const COLOR_LABELS: readonly PresetLabel[] = ["red", "yellow", "green", "blue", "purple"]
