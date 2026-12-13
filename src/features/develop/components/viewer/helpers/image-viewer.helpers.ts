import type { ToolType } from "@/features/develop/types/editor.types"

/**
 * Tools that place a retouch spot — they share the overlay and the crosshair.
 * @param tool - The active tool.
 * @returns True for heal, clone and red eye.
 */
export function isRetouchTool(tool: ToolType): boolean {
  return tool === "heal" || tool === "clone" || tool === "redeye"
}
