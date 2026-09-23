import type { LucideIcon } from "lucide-react"
import { Aperture, Bandage, Blend, Droplet, Focus, Palette, Sparkles, Sun, SwatchBook } from "lucide-react"
import type { MessageKey } from "@shared/i18n"

export interface EditTool {
  /** Panel id in the panel registry. */
  id: string
  labelKey: MessageKey
  icon: LucideIcon
}

/**
 * The mobile "Edit" tab's tool row (UID §8.2, Lightroom-style): the former Light/Color/Effects/Detail tabs and their
 * drill-down sub-panels flattened into one list, in tonal-workflow order.
 */
export const EDIT_TOOLS: EditTool[] = [
  { id: "light", labelKey: "develop.panel.light", icon: Sun },
  { id: "color", labelKey: "common.color", icon: Palette },
  { id: "hsl", labelKey: "develop.panel.hsl", icon: Droplet },
  { id: "colorGrading", labelKey: "develop.panel.colorgrading", icon: SwatchBook },
  { id: "lut", labelKey: "common.lut", icon: Blend },
  { id: "effects", labelKey: "develop.panel.effects", icon: Sparkles },
  { id: "detail", labelKey: "common.detail", icon: Focus },
  { id: "optics", labelKey: "develop.panel.optics", icon: Aperture },
  { id: "retouch", labelKey: "common.healing", icon: Bandage }
]

export const isEditTool = (id: string): boolean => EDIT_TOOLS.some(tool => tool.id === id)
