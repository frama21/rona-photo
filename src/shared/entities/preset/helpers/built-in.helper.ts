import type { Preset } from "../types/preset.types"
import type { EditSettings } from "@/shared/entities/edit-settings"

/**
 * Builds a built-in preset.
 * @param id - The preset id.
 * @param name - The display name.
 * @param folder - The folder it is listed under.
 * @param panels - The panels it changes.
 * @param settings - The values it applies.
 * @returns The preset.
 */
export function preset(
  id: string,
  name: string,
  folder: string,
  panels: Preset["panels"],
  settings: Partial<EditSettings>
): Preset {
  return {
    id: `builtin-${id}`,
    name,
    folder,
    category: "built-in",
    createdAt: "2026-01-01T00:00:00.000Z",
    panels,
    settings
  }
}
