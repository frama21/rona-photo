import type { ToolType } from "@/features/develop/types/editor.types"

/** The three spot tools, in the order the PRD's L3.6 table lists them. */
export const SPOT_TOOLS: Array<{ tool: ToolType; label: string }> = [
  { tool: "heal", label: "Heal" },
  { tool: "clone", label: "Clone" },
  { tool: "redeye", label: "Red Eye" }
]
