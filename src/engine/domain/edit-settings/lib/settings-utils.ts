import type { EditSettings, PanelKey } from "../model/types"
import { createDefaultEditSettings, PANEL_FIELDS } from "../model/defaults"
import { deepClone } from "@engine/util"
import { clampEditSettings } from "./clamp-settings"

/** Deep-ish clone via structuredClone (EditSettings is plain data). */
export function cloneSettings(settings: EditSettings): EditSettings {
  return deepClone(settings)
}

export function settingsEqual(a: EditSettings, b: EditSettings): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

/** True when a panel differs from defaults (drives the modified indicator + reset button). */
export function isPanelModified(settings: EditSettings, panel: PanelKey): boolean {
  const defaults = createDefaultEditSettings()
  return PANEL_FIELDS[panel].some(field => JSON.stringify(settings[field]) !== JSON.stringify(defaults[field]))
}

export function isSettingsModified(settings: EditSettings): boolean {
  return !settingsEqual(settings, createDefaultEditSettings())
}

/** Reset a single panel to defaults, returning a new settings object. */
export function resetPanel(settings: EditSettings, panel: PanelKey): EditSettings {
  const next = cloneSettings(settings)
  const defaults = createDefaultEditSettings()
  for (const field of PANEL_FIELDS[panel]) {
    ;(next as unknown as Record<string, unknown>)[field] = deepClone(defaults[field] as unknown)
  }
  return next
}

/** Extract only the fields of the given panels (for partial presets / selective sync). */
export function extractPanels(settings: EditSettings, panels: PanelKey[]): Partial<EditSettings> {
  const out: Record<string, unknown> = {}
  for (const panel of panels) {
    for (const field of PANEL_FIELDS[panel]) {
      out[field] = deepClone(settings[field] as unknown)
    }
  }
  return out as Partial<EditSettings>
}

/** Apply a partial settings object (preset/sync) on top of existing settings. */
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
