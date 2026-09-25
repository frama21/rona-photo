import type { DbSaveStatus } from "@/app/stores/index"
import type { MessageKey } from "@/shared/i18n/index"

export const SAVE_STATUS: Record<DbSaveStatus, { labelKey: MessageKey; dotClass: string } | null> = {
  idle: null,
  saving: { labelKey: "shell.save-status.saving", dotClass: "text-status-warning animate-pulse" },
  saved: { labelKey: "shell.save-status.saved", dotClass: "text-status-success" },
  error: { labelKey: "shell.save-status.failed", dotClass: "text-status-error" }
}

/** How long "Saved" stays spelled out on mobile before shrinking to just the check. */
export const SAVED_TEXT_MS = 2000
