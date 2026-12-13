import type * as React from "react"
import type { MessageKey } from "@/shared/i18n"
import type { TOOL_PANELS } from "../constants/panel-registry.constants"

/** One Develop panel: its id, its label, and the component that renders it (`compact` = the mobile layout). */
export interface PanelSection {
  value: string
  labelKey: MessageKey
  Panel: React.ComponentType<{ compact: boolean }>
}

export type ToolPanelId = (typeof TOOL_PANELS)[number]

export interface RegistryPanelProps {
  value: string
  compact: boolean
}

export interface DesktopSectionProps {
  value: string
}

export interface CompactProps {
  compact: boolean
}
