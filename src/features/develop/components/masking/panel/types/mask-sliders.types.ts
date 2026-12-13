import type { MaskAdjustments } from "@/shared/entities/edit-settings"
import type { MessageKey } from "@/shared/i18n"

export interface MaskParamMeta {
  key: keyof MaskAdjustments
  /** English name recorded in history entries (stored project data). */
  name: string
  labelKey: MessageKey
  min: number
  max: number
  step: number
  decimals: number
}
