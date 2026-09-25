import type { DbSaveStatus } from "@/app/stores/index"
import type { MessageKey } from "@/shared/i18n/index"

export const SAVE_LABEL: Record<DbSaveStatus, MessageKey> = {
  idle: "shell.save-status.ready",
  saving: "shell.save-status.saving",
  saved: "shell.save-status.saved",
  error: "shell.save-status.failed"
}
