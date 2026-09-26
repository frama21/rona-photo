import type { RailTool } from "@/modules/develop/components/tool-rail/types/tool-rail.types"
import { SlidersHorizontal, Crop as CropIcon, Bandage, Layers, Sparkles } from "lucide-react"

export const TOOLS: RailTool[] = [
  { id: "edit", label: "Edit", icon: SlidersHorizontal },
  { id: "crop", label: "Crop & Straighten", icon: CropIcon, kbd: "R" },
  { id: "retouch", label: "Healing", icon: Bandage, kbd: "Q" },
  { id: "masking", label: "Masking", icon: Layers, kbd: "K" },
  { id: "presets", label: "Presets", icon: Sparkles }
]
