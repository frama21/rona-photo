import type { ParamMeta } from "@/shared/entities/edit-settings"

/** The camera profile Amount slider (0 = no profile, 100 = as designed, 200 = twice as strong). */
export const PROFILE_AMOUNT_META: ParamMeta = {
  label: "Amount",
  min: 0,
  max: 200,
  step: 1,
  decimals: 0,
  defaultValue: 100
}

/** i18n key of each profile's name. */
export const PROFILE_LABEL_KEYS = {
  "lumen-color": "develop.profile.lumen-color",
  "lumen-neutral": "develop.profile.lumen-neutral",
  linear: "develop.profile.linear"
} as const
