import type { MessageKey } from "@/shared/i18n"
import type { LucideIcon } from "lucide-react"

export interface EditTool {
  /** Panel id in the panel registry. */
  id: string
  labelKey: MessageKey
  icon: LucideIcon
}
