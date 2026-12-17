import { PANEL_FIELDS, type PanelKey } from "@/core/entities/edit-settings"

/**
 * A copy of the settings with one value changed. Only the objects on the path are copied, so dragging a slider costs
 * no more than the change.
 * @param target - The settings (not modified).
 * @param path - Dot-separated path, e.g. `vignette.amount`.
 * @param value - The value to set.
 * @returns The new settings, or the same object when the path does not exist.
 */
export function setValue<T extends object>(target: T, path: string, value: unknown): T {
  const [key, ...rest] = path.split(".")
  if (!rest.length) return { ...target, [key]: value }
  const child = (target as Record<string, unknown>)[key]
  if (typeof child !== "object" || child === null) return target
  const next = setValue(child, rest.join("."), value)
  return next === child ? target : { ...target, [key]: next }
}

/**
 * Which panel a dot-path belongs to, e.g. "vignette.amount" → effects.
 * @param path - The adjustment's dot-path.
 * @returns The panel, or null for a path outside the panels.
 */
export function panelForPath(path: string): PanelKey | null {
  const root = path.split(".")[0]
  for (const [panel, fields] of Object.entries(PANEL_FIELDS) as Array<[PanelKey, string[]]>)
    if (fields.includes(root)) return panel
  return null
}
