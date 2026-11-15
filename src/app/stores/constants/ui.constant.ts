import type { ModalId, UISlice } from "@/app/stores/types/stores.types"

/** Each modal's open flag (the flags every dialog, and Back-closes-overlay, already read). */
export const MODAL_FLAG = {
  settings: "settingsOpen",
  import: "importDialogOpen",
  export: "exportDialogOpen",
  "shortcuts-help": "shortcutsHelpOpen",
  enhance: "enhanceDialogOpen",
  "preset-sync": "presetSyncOpen"
} as const satisfies Record<ModalId, keyof UISlice>
