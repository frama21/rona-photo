/** Project-level states that must be explained, not hidden (UI/UX §5.4): read-only and save failure. */
import { useAppStore } from "@shared/store"
import { Banner } from "@shared/ui"
import { useT } from "@shared/i18n"

export function ProjectBanners(): React.JSX.Element | null {
  const t = useT()

  const readOnly = useAppStore(s => s.catalog.readOnly)
  const saveFailed = useAppStore(s => s.status.dbSaveStatus === "error")
  if (!readOnly && !saveFailed) return null
  return (
    <>
      {readOnly && (
        <Banner tone="warning" title={t("shell.project-banners.read-only-project")}>
          {t("shell.project-banners.this-project-was-saved")}
        </Banner>
      )}
      {saveFailed && !readOnly && (
        <Banner tone="error" title={t("shell.project-banners.changes-could-not-be")}>
          {t("shell.project-banners.your-edits-are-still")}
        </Banner>
      )}
    </>
  )
}
