import type { CropField } from "@/features/develop/components/viewer/types/crop-keys.types"
import type { MessageKey } from "@/shared/i18n/index"
import type { ParamMeta } from "@/shared/entities/edit-settings/index"

export const CROP_FIELDS: Array<{ field: CropField; labelKey: MessageKey }> = [
  { field: "x", labelKey: "develop.crop-panel.field-x" },
  { field: "y", labelKey: "develop.crop-panel.field-y" },
  { field: "width", labelKey: "develop.crop-panel.field-width" },
  { field: "height", labelKey: "develop.crop-panel.field-height" }
]

export const ANGLE_META: ParamMeta = {
  label: "Angle",
  min: -45,
  max: 45,
  step: 0.1,
  decimals: 1,
  defaultValue: 0
}
