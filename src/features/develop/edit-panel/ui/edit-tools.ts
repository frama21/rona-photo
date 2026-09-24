import type { LucideIcon } from "lucide-react"
import { Aperture, Bandage, Blend, Focus, Palette, Sparkles, Sun } from "lucide-react"
import type { MessageKey } from "@shared/i18n"

export interface EditTool {
  /** Panel id in the panel registry. */
  id: string
  labelKey: MessageKey
  icon: LucideIcon
}

/**
 * The mobile "Edit" tab's tool row (UID §8.2, Lightroom-style): the former Light/Color/Effects/Detail tabs and their
 * drill-down sub-panels flattened into one list, in Lightroom's order.
 */
export const EDIT_TOOLS: EditTool[] = [
  { id: "light", labelKey: "develop.panel.light", icon: Sun },
  // Color carries Color Mix (HSL) and Grading as sub-views on mobile, like Lightroom.
  { id: "color", labelKey: "common.color", icon: Palette },
  { id: "effects", labelKey: "develop.panel.effects", icon: Sparkles },
  { id: "detail", labelKey: "common.detail", icon: Focus },
  { id: "optics", labelKey: "develop.panel.optics", icon: Aperture },
  { id: "retouch", labelKey: "common.healing", icon: Bandage },
  { id: "lut", labelKey: "common.lut", icon: Blend }
]

/**
 * Whether an id is one of the mobile Edit tools.
 * @param id - The tool id.
 * @returns True for an Edit tool.
 */
export const isEditTool = (id: string): boolean => EDIT_TOOLS.some(tool => tool.id === id)
