import type { ParamMeta } from "@/shared/entities/edit-settings/index"

export const INTENSITY_META: ParamMeta = {
  label: "Intensity", // i18n-ignore: engine meta; the field is labelled with t("common.intensity") below
  min: 0,
  max: 100,
  step: 1,
  decimals: 0,
  defaultValue: 100
}
