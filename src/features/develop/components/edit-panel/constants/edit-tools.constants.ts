import type { EditTool } from "@/features/develop/components/edit-panel/types/edit-tools.types"
import { Sun, Palette, Contrast, Focus, Aperture, Bandage, SwatchBook } from "lucide-react"

/**
 * The mobile "Edit" tab's tool row (UID §8.2, Lightroom-style): the former Light/Color/Effects/Detail tabs and their
 * drill-down sub-panels flattened into one list, in Lightroom's order.
 */
export const EDIT_TOOLS: EditTool[] = [
  { id: "light", labelKey: "develop.panel.light", icon: Sun },
  // Color carries Color Mix (HSL) and Grading as sub-views on mobile, like Lightroom.
  { id: "color", labelKey: "common.color", icon: Palette },
  { id: "effects", labelKey: "develop.panel.effects", icon: Contrast },
  { id: "detail", labelKey: "common.detail", icon: Focus },
  { id: "optics", labelKey: "develop.panel.optics", icon: Aperture },
  { id: "retouch", labelKey: "common.healing", icon: Bandage },
  // Camera profile as a filmstrip (desktop: the Profile section with a hover preview).
  { id: "profile", labelKey: "develop.profile.label", icon: SwatchBook }
]
