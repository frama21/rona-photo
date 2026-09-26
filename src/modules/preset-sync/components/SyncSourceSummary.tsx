import { useT } from "@/shared/i18n"
import { useSyncSource } from "../hooks/use-sync-source.hook"
import { SourceThumb } from "./SourceThumb"

/** The source photo and how many photos receive its settings. */
export function SyncSourceSummary() {
  const t = useT()
  const { source, targetIds } = useSyncSource()
  return (
    <div className="flex items-center gap-3 rounded-md border border-panel-border bg-panel p-2">
      {source ? (
        <>
          <SourceThumb image={source} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-foreground">{source.fileName}</p>
            <p className="text-xs text-muted-foreground">{t("presets.sync-settings-dialog.source-photo")}</p>
          </div>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">
          {t("presets.sync-settings-dialog.no-active-photo-selected")}
        </p>
      )}
      <span className="shrink-0 text-xs text-muted-foreground">
        → {t("presets.sync-settings-dialog.targets", { count: targetIds.length })}
      </span>
    </div>
  )
}
