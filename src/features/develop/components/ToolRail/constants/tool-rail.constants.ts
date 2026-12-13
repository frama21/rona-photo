import type { RailTool } from "@/features/develop/components/ToolRail/types/tool-rail.types"
import { SlidersHorizontal, Crop as CropIcon, Layers, Bookmark } from "lucide-react"

export const TOOLS: RailTool[] = [
  { id: "edit", label: "Edit", icon: SlidersHorizontal },
  { id: "crop", label: "Crop & Straighten", icon: CropIcon, kbd: "R" },
  { id: "masking", label: "Masking", icon: Layers, kbd: "K" },
  { id: "presets", label: "Presets", icon: Bookmark }
]
