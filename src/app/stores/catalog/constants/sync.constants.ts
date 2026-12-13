import { type PanelKey, PANEL_FIELDS } from "@/shared/entities/edit-settings/index"

/** Sync edits between photos (FR-PRE-003): selective sync and Match Total Exposures. */
export const ALL_SYNC_PANELS: PanelKey[] = (Object.keys(PANEL_FIELDS) as PanelKey[]).filter(
  p => p !== "crop" && p !== "retouch"
)
