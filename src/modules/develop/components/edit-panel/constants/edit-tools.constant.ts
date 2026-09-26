import type { EditTool } from "@/modules/develop/components/edit-panel/types/edit-tools.types"
import { Sun, Palette, Sparkles, Focus, Aperture, Bandage, SwatchBook } from "lucide-react"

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
  // Mobile only: the Light panel's profile row as a filmstrip (desktop keeps it in Light).
  { id: "profile", labelKey: "develop.profile.label", icon: SwatchBook }
]
