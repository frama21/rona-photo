import type { DbSaveStatus } from "@/app/stores"
import type { MessageKey } from "@/shared/i18n"

export const SAVE_LABEL: Record<DbSaveStatus, MessageKey> = {
  idle: "shell.save-status.ready",
  saving: "shell.save-status.saving",
  saved: "shell.save-status.saved",
  error: "shell.save-status.failed"
}
