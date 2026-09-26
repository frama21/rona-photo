import type { EditSettings, PanelKey } from "../types/edit-settings.types"
import { createDefaultEditSettings } from "./defaults.helper"
import { PANEL_FIELDS } from "@/shared/entities/edit-settings/constants/defaults.constant"
import { deepClone } from "@/core/helpers"
import { clampEditSettings } from "./clamp-settings.helper"

/**
 * Deep-ish clone via structuredClone (EditSettings is plain data).
 * @param settings - The settings to copy.
 * @returns An independent copy.
 */
function cloneSettings(settings: EditSettings): EditSettings {
  return deepClone(settings)
}

/**
 * Whether two settings objects hold the same values.
 * @param a - One settings object.
 * @param b - The other settings object.
 * @returns True when they are equal.
 */
export function settingsEqual(a: EditSettings, b: EditSettings): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

/**
 * True when a panel differs from defaults (drives the modified indicator + reset button).
 * @param settings - The current settings.
 * @param panel - The panel to check.
 * @returns True when the panel is modified.
 */
export function isPanelModified(settings: EditSettings, panel: PanelKey): boolean {
  const defaults = createDefaultEditSettings()
  return PANEL_FIELDS[panel].some(field => JSON.stringify(settings[field]) !== JSON.stringify(defaults[field]))
}

/**
 * How many panels differ from their defaults (the same test as each panel's modified indicator). Derived from the saved
 * settings, so it holds after a reload, unlike the in-session history.
 * @param settings - The current settings.
 * @returns The number of modified panels.
 */
export function countModifiedPanels(settings: EditSettings): number {
  return (Object.keys(PANEL_FIELDS) as PanelKey[]).filter(panel => isPanelModified(settings, panel)).length
}

/**
 * Whether any setting differs from the defaults.
 * @param settings - The settings.
 * @returns True when the photo has been edited.
 */
export function isSettingsModified(settings: EditSettings): boolean {
  return !settingsEqual(settings, createDefaultEditSettings())
}

/**
 * Reset a single panel to defaults, returning a new settings object.
 * @param settings - The current settings.
 * @param panel - The panel to reset.
 * @returns New settings with that panel at its defaults.
 */
export function resetPanel(settings: EditSettings, panel: PanelKey): EditSettings {
  const next = cloneSettings(settings)
  const defaults = createDefaultEditSettings()
  for (const field of PANEL_FIELDS[panel]) {
    ;(next as unknown as Record<string, unknown>)[field] = deepClone(defaults[field] as unknown)
  }
  return next
}

/**
 * Extract only the fields of the given panels (for partial presets / selective sync).
 * @param settings - The source settings.
 * @param panels - The panels to copy.
 * @returns A partial settings object with only those panels.
 */
export function extractPanels(settings: EditSettings, panels: PanelKey[]): Partial<EditSettings> {
  const out: Record<string, unknown> = {}
  for (const panel of panels) {
    for (const field of PANEL_FIELDS[panel]) {
      out[field] = deepClone(settings[field] as unknown)
    }
  }
  return out as Partial<EditSettings>
}

/**
 * Apply a partial settings object (preset/sync) on top of existing settings.
 * @param settings - The current settings.
 * @param partial - The values to apply (only known keys are used).
 * @returns New settings with the partial applied.
 */
export function applyPartialSettings(settings: EditSettings, partial: Partial<EditSettings>): EditSettings {
  const next = cloneSettings(settings)
  const defaults = createDefaultEditSettings() as unknown as Record<string, unknown>
  for (const [key, value] of Object.entries(partial)) {
    if (value === undefined) continue
    // Only apply keys the settings shape actually declares. An imported preset is
    // untrusted JSON; this drops unknown fields and, crucially, __proto__/constructor
    // (a computed `next[key] = …` would otherwise rebind this object's prototype).
    if (!Object.hasOwn(defaults, key)) continue
    // Keep numeric fields finite — a preset with exposure:1e400 or "x" would reach
    // gl.uniform1f as Infinity/NaN and poison the render pass.
    if (typeof defaults[key] === "number") {
      const n = Number(value)
      if (Number.isFinite(n)) (next as unknown as Record<string, unknown>)[key] = n
    } else {
      ;(next as unknown as Record<string, unknown>)[key] = deepClone(value)
    }
  }
  return clampEditSettings(next)
}
