import type { t as Translate } from "@/shared/i18n"
import { BY_VALUE, TOOL_PANELS } from "../constants/panel-registry.constants"
import type { ToolPanelId } from "../types/panel-registry.types"

/**
 * Whether a value is a mobile tool panel id.
 * @param value - The id.
 * @returns True for a tool panel.
 */
export function isToolPanel(value: string): value is ToolPanelId {
  return (TOOL_PANELS as readonly string[]).includes(value)
}

/**
 * The translated label of a panel.
 * @param t - The translate function.
 * @param value - The panel id.
 * @returns The label, or the id when unknown.
 */
export function panelLabel(t: typeof Translate, value: string): string {
  const section = BY_VALUE.get(value)
  return section ? t(section.labelKey) : value
}
