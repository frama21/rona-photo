import { PANEL_LABELS, type PanelKey } from "@/core/entities/edit-settings"

export const ALL_PANELS = Object.keys(PANEL_LABELS) as PanelKey[]
/** Per-photo panels, left unticked by default. */
export const DEFAULT_UNCHECKED: ReadonlySet<PanelKey> = new Set(["crop", "retouch", "geometry"])
