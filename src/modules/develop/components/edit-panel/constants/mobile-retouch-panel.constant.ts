import type { ToolType } from "@/modules/develop/types/editor.types"

export const SPOT_TOOLS: Array<{ tool: ToolType; label: string }> = [
  { tool: "heal", label: "Heal" },
  { tool: "clone", label: "Clone" },
  { tool: "redeye", label: "Red Eye" }
]
