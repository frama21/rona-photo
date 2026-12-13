import type { MessageKey } from "@/shared/i18n/index"
import { Trash2 } from "lucide-react"

export interface ActionDef {
  labelKey: MessageKey
  icon: typeof Trash2
  disabled: boolean
  /** Shown in the error tone (removing photos). */
  destructive?: boolean
  onClick: () => void
}
