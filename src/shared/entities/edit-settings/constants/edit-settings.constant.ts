import type { CameraProfileId, ColorRange } from "@/shared/entities/edit-settings/types/edit-settings.types"

export const COLOR_RANGES: ColorRange[] = ["red", "orange", "yellow", "green", "aqua", "blue", "purple", "magenta"]

/** Every bundled camera profile id, in menu order (ADR-0023). */
export const CAMERA_PROFILE_IDS: readonly CameraProfileId[] = ["lumen-color", "lumen-neutral", "linear"]

/** The profile a RAW starts with. */
export const DEFAULT_CAMERA_PROFILE: CameraProfileId = "lumen-color"
