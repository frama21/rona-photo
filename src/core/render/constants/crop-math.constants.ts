import type { CropAspect, CropGuide } from "@/shared/entities/edit-settings/index"

export const ASPECT_PRESETS: Array<{ value: CropAspect; label: string }> = [
  { value: "free", label: "Free" },
  { value: "original", label: "Original" },
  { value: "1:1", label: "1:1" },
  { value: "4:5", label: "4:5" },
  { value: "5:4", label: "5:4" },
  { value: "2:3", label: "2:3" },
  { value: "3:2", label: "3:2" },
  { value: "16:9", label: "16:9" },
  { value: "9:16", label: "9:16" },
  { value: "21:9", label: "21:9" },
  { value: "1:2.39", label: "1:2.39" }
]

export const PHI_MINOR = 0.381966

// 1/φ² — the short side of the golden section
export const GRID_DIVISIONS = 4

export const CROP_GUIDES: Array<{ value: CropGuide; label: string }> = [
  { value: "thirds", label: "Rule of Thirds" },
  { value: "golden", label: "Golden Ratio" },
  { value: "diagonal", label: "Diagonal" },
  { value: "triangle", label: "Triangle" },
  { value: "grid", label: "Grid" },
  { value: "center", label: "Center Cross" }
]
