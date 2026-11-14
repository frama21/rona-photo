/** Project-level states that must be explained, not hidden (UI/UX §5.4): read-only and save failure. */
import { useAppStore } from "@/app/stores"
import { Banner, Button } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { scheduleProjectSave } from "@/app/stores/persistence"

export function ProjectBanners(): React.JSX.Element | null {
  const t = useT()

  const readOnly = useAppStore(s => s.catalog.readOnly)
  const saveFailed = useAppStore(s => s.status.dbSaveStatus === "error")
  const updateReady = useAppStore(s => s.ui.updateReady)
  const requestUpdateApply = useAppStore(s => s.ui.requestUpdateApply)
  if (!readOnly && !saveFailed && !updateReady) return null
  return (
    <>
      {readOnly && (
        <Banner tone="warning" title={t("shell.project-banners.read-only-project")}>
          {t("shell.project-banners.this-project-was-saved")}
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
