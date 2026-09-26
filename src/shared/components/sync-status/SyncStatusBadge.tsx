import { AlertTriangle, Check, Clock, Loader2 } from "lucide-react"
import { useSyncRefreshStore } from "@/shared/services/processing"
import { useT } from "@/shared/i18n"
import { cn } from "@/shared/helpers/cn.helper"

const ICONS = { pending: Clock, working: Loader2, done: Check, failed: AlertTriangle } as const

/**
 * A photo's post-sync refresh state, overlaid bottom-right on its thumbnail (grid and filmstrip): waiting, applying,
 * synced (briefly) or failed. Renders nothing otherwise. Place inside a `relative` container.
 * @param props - The photo id and whether the cell is small (filmstrip).
 * @returns The badge, or null.
 */
export function SyncStatusBadge({ imageId, compact = false }: { imageId: string; compact?: boolean }) {
  const t = useT()
  const status = useSyncRefreshStore(s => s.status[imageId])
  if (!status) return null
  const Icon = ICONS[status]
  return (
    <span
      role="status"
      aria-label={t(`common.sync-status.${status}`)}
      title={t(`common.sync-status.${status}`)}
      className={cn(
        "animate-fade-in absolute bottom-1 right-1 flex items-center gap-1 rounded-full bg-black/60 text-white",
        compact ? "p-0.5" : "px-1.5 py-0.5 text-xs",
        status === "done" && "bg-success text-white",
        status === "failed" && "bg-destructive text-white"
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn(compact ? "size-2.5" : "size-3", status === "working" && "animate-spin")}
      />
      {compact ? null : t(`common.sync-status.${status}`)}
    </span>
  )
}
