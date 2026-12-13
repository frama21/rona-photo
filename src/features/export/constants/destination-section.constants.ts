import type { MessageKey } from "@/shared/i18n"
import type { ExportDestinationKind } from "../types/export.types"

/** Help line under the destination picker, per destination. */
export const HELP: Record<ExportDestinationKind, MessageKey> = {
  folder: "export.destination-section.help-folder",
  source: "export.destination-section.help-source",
  downloads: "export.destination-section.help-downloads",
  share: "export.destination-section.help-share"
}
