import type { MessageKey } from "@/shared/i18n/index"
import type { LucideIcon } from "lucide-react"

export interface EditTool {
  /** Panel id in the panel registry. */
  id: string
  labelKey: MessageKey
  icon: LucideIcon
}
