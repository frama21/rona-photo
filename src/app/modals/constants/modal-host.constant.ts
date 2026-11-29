import type { ModalEntry } from "@/app/stores/index"
import { modal as settings } from "@/modules/settings/index"
import { modal as importPhotos } from "@/modules/import/index"
import { modal as exportPhotos } from "@/modules/export/index"
import { modal as diagnostics } from "@/modules/diagnostics/index"
import { modal as shortcutsHelp } from "@/modules/shortcuts-help/index"
import { modal as enhance } from "@/modules/enhance/index"
import { modal as presetSync } from "@/modules/preset-sync/index"
import { modal as suiteWorkflow } from "@/modules/suite-workflow/index"

export const MODALS: ModalEntry[] = [
  settings,
  importPhotos,
  exportPhotos,
  diagnostics,
  shortcutsHelp,
  enhance,
  presetSync,
  suiteWorkflow
]
