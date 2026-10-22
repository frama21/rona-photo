import { DEFAULT_CAMERA_PROFILE, type CameraProfileId, type PhotoMatch } from "@/shared/entities/edit-settings"
import { PROFILE_LABEL_KEYS } from "../constants/profile-selector.constant"

/**
 * i18n key of a profile's name in the list: the default profile says when it is matched to this photo's camera (ADR-0032).
 * @param id - The profile.
 * @param match - The photo's colour match, if it has one.
 * @returns The key.
 */
export function profileLabelKey(
  id: CameraProfileId,
  match: PhotoMatch | undefined
): (typeof PROFILE_LABEL_KEYS)[CameraProfileId] | "develop.profile.lumen-color-matched" {
  return id === DEFAULT_CAMERA_PROFILE && match ? "develop.profile.lumen-color-matched" : PROFILE_LABEL_KEYS[id]
}
