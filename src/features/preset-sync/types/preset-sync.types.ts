import type { PanelKey } from "@/shared/entities/edit-settings"
import type { ImageRecord } from "@/shared/entities/image-record"

/** The panels ticked for the sync, shared by the checklist and the footer. */
export interface PresetSyncState {
  checked: PanelKey[]
  togglePanel: (panel: PanelKey, on: boolean) => void
  reset: () => void
}

/** The active photo (the source) and the other selected photos (the targets). */
export interface SyncSource {
  activeImageId: string | null
  source: ImageRecord | null
  targetIds: string[]
}

export interface SourceThumbProps {
  image: ImageRecord
}
