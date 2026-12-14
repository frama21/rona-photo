import type { PanelKey } from "@/shared/entities/edit-settings"

/**
 * Framing is per-photo: Auto-Sync must never re-crop or re-heal the rest of
 * the selection while you drag a handle on one of them. Explicit Sync can
 * still copy these — it asks first.
 */
export const AUTO_SYNC_EXCLUDED: ReadonlySet<PanelKey> = new Set<PanelKey>(["crop", "retouch"])
