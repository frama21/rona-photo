import type { MessageKey } from "@/shared/i18n/index"

export interface FieldSpec {
  key: string
  labelKey: MessageKey
  value: number
  min: number
  max: number
  decimals: number
  unit: string
  set: (v: number) => void
}
