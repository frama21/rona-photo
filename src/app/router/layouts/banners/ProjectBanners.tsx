/** Project-level states that must be explained, not hidden (UI/UX §5.4): read-only and save failure. */
import * as React from "react"
import { X } from "lucide-react"
import {
  catalogRoot,
  hasValidBackup,
  keepMine,
  recoverFromBanner,
  reloadFromDisk
} from "@/shared/services/catalog"
import { useAppStore } from "@/app/stores"
import { Banner, Button } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { scheduleProjectSave } from "@/app/stores/persistence"

/** Shared catalog damaged (Katalog.mdx, E2-8): one action, restore from the backup when it is valid, else start new. */
function DamagedCatalogBanner(): React.JSX.Element | null {
  const t = useT()
  const projectId = useAppStore(s => s.catalog.projectId)
  const [hidden, setHidden] = React.useState<string | null | undefined>(undefined)
  const [backup, setBackup] = React.useState<boolean | null>(null)
  const [busy, setBusy] = React.useState(false)
  React.useEffect(() => {
    let live = true
    const root = catalogRoot()
    void (root ? hasValidBackup(root) : Promise.resolve(false)).then(ok => live && setBackup(ok))
    return () => {
      live = false
    }
  }, [projectId])
  if (hidden === projectId || backup === null) return null
  return (
    <Banner
      tone="error"
      title={t("catalog.damaged-title")}
      action={
        <>
          <Button
            variant="outlined"
            size="small"
            loading={busy}
            onClick={() => {
              setBusy(true)
              void recoverFromBanner(backup ? "backup" : "fresh").finally(() => setBusy(false))
            }}
          >
            {t(backup ? "catalog.restore-backup" : "catalog.start-new")}
          </Button>
          <Button
            variant="text"
            size="small"
            label={t("catalog.damaged-hide")}
            icon={<X aria-hidden className="size-4!" />}
            onClick={() => setHidden(projectId)}
          />
        </>
      }
    >
      {t("catalog.damaged-note")}
    </Banner>
  )
}

export function ProjectBanners(): React.JSX.Element | null {
  const t = useT()

  const readOnly = useAppStore(s => s.catalog.readOnly)
  const photosMissing = useAppStore(s => s.catalog.photosMissing)
  const saveFailed = useAppStore(s => s.status.dbSaveStatus === "error")
  const updateReady = useAppStore(s => s.ui.updateReady)
  const requestUpdateApply = useAppStore(s => s.ui.requestUpdateApply)
  const corrupt = useAppStore(s => s.catalog.catalogStatus === "corrupt")
  const changedOutside = useAppStore(s => s.status.externalDbChange)
  if (!readOnly && !saveFailed && !updateReady && !corrupt && !changedOutside) return null
  return (
    <>
      {changedOutside && (
        <Banner
          tone="warning"
          title={t("project.changed-outside-title", { app: "RONA" })}
          action={
            <>
              <Button variant="outlined" size="small" onClick={() => void reloadFromDisk()}>
                {t("project.reload")}
              </Button>
              <Button variant="text" size="small" onClick={() => void keepMine()}>
                {t("project.keep-mine")}
              </Button>
            </>
          }
        >
          {t("project.changed-outside-note")}
        </Banner>
      )}
      {corrupt && <DamagedCatalogBanner />}
      {readOnly && (
        <Banner tone="warning" title={t("shell.project-banners.read-only-project")}>
          {photosMissing > 0
            ? t("shell.project-banners.photos-unreadable", { count: photosMissing })
            : t("shell.project-banners.this-project-was-saved")}
        </Banner>
      )}
      {updateReady && (
        <Banner
          tone="info"
          title={t("shell.project-banners.update-ready")}
          action={
            <Button variant="outlined" size="small" onClick={requestUpdateApply}>
              {t("shell.project-banners.reload")}
            </Button>
          }
        >
          {t("shell.project-banners.update-note")}
        </Banner>
      )}
      {saveFailed && !readOnly && (
        <Banner
          tone="error"
          title={t("shell.project-banners.changes-could-not-be")}
          action={
            <Button variant="outlined" size="small" onClick={() => scheduleProjectSave(true)}>
              {t("shell.project-banners.retry-save")}
            </Button>
          }
        >
          {t("shell.project-banners.your-edits-are-still")}
        </Banner>
      )}
    </>
  )
}
