import type { PanelKey } from "@/shared/entities/edit-settings"
import { ALL_PANELS, DEFAULT_UNCHECKED } from "../constants/preset-sync.constant"

/**
 * The panels ticked by default (everything except crop, geometry and similar per-photo panels).
 * @returns The panels.
 */
export function defaultChecked(): PanelKey[] {
  return ALL_PANELS.filter(p => !DEFAULT_UNCHECKED.has(p))
}
