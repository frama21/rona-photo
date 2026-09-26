import { PANEL_FIELDS } from "@/shared/entities/edit-settings"
import type { PanelKey } from "@/shared/entities/edit-settings"

/**
 * Sets a value at a dot-path inside a draft object.
 * @param target - The draft object.
 * @param path - Dot-separated path, e.g. `vignette.amount`.
 * @param value - The value to set.
 */
export function setByPath(target: Record<string, unknown>, path: string, value: unknown): void {
  const keys = path.split(".")
  let obj: Record<string, unknown> = target
  for (const key of keys.slice(0, -1)) {
    const next = obj[key]
    if (typeof next !== "object" || next === null) return
    obj = next as Record<string, unknown>
  }
  obj[keys[keys.length - 1]] = value
}

/**
 * Which panel a `setAdjustment` dot-path belongs to, e.g. "vignette.amount" → effects.
 * @param path - The adjustment's dot-path.
 * @returns The panel, or null for a path outside the panels.
 */
export function panelForPath(path: string): PanelKey | null {
  const root = path.split(".")[0]
  for (const [panel, fields] of Object.entries(PANEL_FIELDS) as Array<[PanelKey, string[]]>) {
    if (fields.includes(root)) return panel
  }
  return null
}
