import { useSyncRefreshStore } from "@/shared/services/processing"
import { useT } from "@/shared/i18n"
import { cn } from "@/shared/helpers/cn.helpers"
import { Spinner } from "@/shared/components/ui"
import { ICONS } from "./constants/sync-status-badge.constants"

/**
 * A photo's post-sync refresh state, overlaid bottom-right on its thumbnail (grid and filmstrip): waiting, applying,
 * synced (briefly) or failed. Renders nothing otherwise. Place inside a `relative` container.
 * @param props - The photo id and whether the cell is small (filmstrip).
 * @returns The badge, or null.
 */
export function SyncStatusBadge({ imageId, compact = false }: Readonly<{ imageId: string; compact?: boolean }>) {
  const t = useT()
  const status = useSyncRefreshStore(s => s.status[imageId])
  if (!status) return null
  const Icon = status === "working" ? null : ICONS[status]
  return (
    <output
      aria-label={t(`common.sync-status.${status}`)}
      title={t(`common.sync-status.${status}`)}
      className={cn(
        "animate-fade-in absolute bottom-1 right-1 flex items-center gap-1 rounded-full bg-black/60 text-white",
        compact ? "p-0.5" : "px-1.5 py-0.5 text-xs",
        status === "done" && "bg-success text-white",
        status === "failed" && "bg-danger-fill text-on-danger-fill"
      )}
    >
      {Icon ? (
        <Icon aria-hidden="true" className={compact ? "size-2.5" : "size-3"} />
      ) : (
        <Spinner className={cn("border-white/30 border-t-white", compact ? "size-2.5" : "size-3")} />
      )}
      {compact ? null : t(`common.sync-status.${status}`)}
    </output>
  )
}
