import type { MessageKey } from "@/shared/i18n/index"
import type { LucideIcon } from "lucide-react"

export interface MobileToolbarProps {
  activeSection: string
  onSectionChange: (section: string) => void
}

export interface SectionDef {
  id: string
  labelKey: MessageKey
  icon: LucideIcon
  sheet: "tools" | "masks" | "presets"
}
