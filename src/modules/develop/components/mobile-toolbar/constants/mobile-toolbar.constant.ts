import type { SectionDef } from "@/modules/develop/components/mobile-toolbar/types/mobile-toolbar.types"
import { SlidersHorizontal, Layers, WandSparkles, Crop as CropIcon } from "lucide-react"

/** "Edit" gathers every adjustment panel into one tab; its tools live in the row above (MobileEditTools). */
export const SECTIONS: SectionDef[] = [
  { id: "edit", labelKey: "common.edit", icon: SlidersHorizontal, sheet: "tools" },
  { id: "masks", labelKey: "develop.panel.masks", icon: Layers, sheet: "masks" },
  { id: "presets", labelKey: "common.presets", icon: WandSparkles, sheet: "presets" },
  { id: "crop", labelKey: "develop.panel.crop", icon: CropIcon, sheet: "tools" }
]
