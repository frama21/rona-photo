/**
 * Preset import/export serialization (PRD FR-PRE-001/002).
 * File format: { app: 'LUMEN', type: 'presets', version, presets: Preset[] }.
 * parsePresetFile also accepts a bare array of presets or a single preset object.
 */
import type { EditSettings, PanelKey } from "@/shared/entities/edit-settings"
import { PANEL_FIELDS } from "@/shared/entities/edit-settings"
import type { Preset } from "@/shared/entities/preset"
import { uuid } from "@/shared/helpers/uuid.helper"
import { parseXmpString, parseLrtemplate } from "@/shared/entities/xmp"
import { assertSize, isWithinJsonDepth } from "@/shared/services/input-limits.service"
import {
  MAX_XMP_BYTES,
  MAX_LRTEMPLATE_BYTES,
  MAX_PRESET_JSON_BYTES,
  MAX_JSON_DEPTH
} from "@/app/config/app.config"

/**
 * Serialises presets in LUMEN's preset file format.
 * @param presets - The presets.
 * @returns The JSON text.
 */
export function serializePresets(presets: Preset[]): string {
  return JSON.stringify({ app: "LUMEN", type: "presets", version: "1.0.0", presets }, null, 2)
}

/**
 * Reverse lookup: which panels do the given setting keys belong to?
 * @param settings - The preset's settings.
 * @returns The panels.
 */
function derivePanelsFromSettings(settings: Record<string, unknown>): PanelKey[] {
  const keys = new Set(Object.keys(settings))
  const panels: PanelKey[] = []
  for (const [panel, fields] of Object.entries(PANEL_FIELDS) as [PanelKey, (keyof EditSettings)[]][]) {
    if (fields.some(field => keys.has(field as string))) {
      panels.push(panel)
    }
  }
  return panels
}

/**
 * Whether a value is a known panel key.
 * @param value - The value.
 * @returns True for a panel key.
 */
function isValidPanelKey(value: unknown): value is PanelKey {
  return typeof value === "string" && value in PANEL_FIELDS
}

/**
 * Parses a preset file. Accepts the LUMEN wrapper format, a bare array of
 * presets, or a single preset object. Each imported preset gets a fresh id,
 * category 'user', and a folder / panels fallback.
 * @throws {Error} With a descriptive message when the file is invalid.
 * @param text - The file's text.
 * @returns The imported presets.
 */
export function parsePresetFile(text: string): Preset[] {
  assertSize(text.length, MAX_PRESET_JSON_BYTES, "Preset file")
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error("File is not valid JSON.")
  }
  if (!isWithinJsonDepth(data, MAX_JSON_DEPTH)) {
    throw new Error("Preset file is too deeply nested.")
  }

  let items: unknown[]
  if (Array.isArray(data)) {
    items = data
  } else if (data !== null && typeof data === "object") {
    const wrapper = data as { presets?: unknown }
    if (Array.isArray(wrapper.presets)) {
      items = wrapper.presets
    } else if ("presets" in wrapper) {
      throw new Error('Invalid preset file: "presets" is not an array.')
    } else {
      items = [data]
    }
  } else {
    throw new Error("Invalid preset file: expected an object or an array of presets.")
  }

  if (items.length === 0) {
    throw new Error("Preset file contains no presets.")
  }

  return items.map((item, index) => {
    if (item === null || typeof item !== "object" || Array.isArray(item)) {
      throw new Error(`Preset #${index + 1} is not an object.`)
    }
    const raw = item as Record<string, unknown>
    if (typeof raw.name !== "string" || raw.name.trim().length === 0) {
      throw new Error(`Preset #${index + 1} is missing a "name".`)
    }
    if (raw.settings === null || typeof raw.settings !== "object" || Array.isArray(raw.settings)) {
      throw new Error(`Preset "${raw.name}" is missing a "settings" object.`)
    }

    const settings = raw.settings as Partial<EditSettings>
    const declaredPanels = Array.isArray(raw.panels) ? raw.panels.filter(isValidPanelKey) : []
    const panels =
      declaredPanels.length > 0 ? declaredPanels : derivePanelsFromSettings(settings as Record<string, unknown>)

    return {
      id: uuid(),
      name: raw.name.trim(),
      folder: typeof raw.folder === "string" && raw.folder.trim().length > 0 ? raw.folder.trim() : "Imported",
      category: "user" as const,
      createdAt: new Date().toISOString(),
      panels,
      settings
    }
  })
}

/**
 * Builds a user preset from parsed settings (XMP / lrtemplate import path).
 * @param name - The preset name.
 * @param settings - The parsed settings.
 * @returns The preset.
 */
function presetFromSettings(name: string, settings: Partial<EditSettings>): Preset {
  return {
    id: uuid(),
    name,
    folder: "Imported",
    category: "user",
    createdAt: new Date().toISOString(),
    panels: derivePanelsFromSettings(settings as Record<string, unknown>),
    settings
  }
}

/**
 * "my preset.xmp" → "my preset" (fallback preset name).
 * @param fileName - The file name.
 * @returns The name without extension.
 */
function baseName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, "").trim() || fileName
}

/**
 * Parses a preset import file, dispatching by extension:
 * .xmp → Adobe camera-raw sidecar, .lrtemplate → Lightroom develop preset,
 * anything else → LUMEN JSON (parsePresetFile).
 * @throws {Error} With a descriptive message when the file is invalid.
 * @param fileName - The file name.
 * @param text - The file's text.
 * @returns The imported presets.
 */
export function parsePresetImport(fileName: string, text: string): Preset[] {
  const ext = /\.([^.]+)$/.exec(fileName.toLowerCase())?.[1]

  if (ext === "xmp") {
    assertSize(text.length, MAX_XMP_BYTES, "XMP file")
    const { settings } = parseXmpString(text)
    if (Object.keys(settings).length === 0) {
      throw new Error("No camera-raw develop settings found in the XMP file.")
    }
    return [presetFromSettings(baseName(fileName), settings)]
  }

  if (ext === "lrtemplate") {
    assertSize(text.length, MAX_LRTEMPLATE_BYTES, "Lightroom template")
    const { name, settings } = parseLrtemplate(text)
    if (Object.keys(settings).length === 0) {
      throw new Error("No develop settings found in the Lightroom template.")
    }
    return [presetFromSettings(name ?? baseName(fileName), settings)]
  }

  return parsePresetFile(text)
}
