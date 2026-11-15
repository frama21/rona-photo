import { useAppStore } from "@/app/stores"
import { APP_NAME, APP_VERSION, DB_VERSION } from "@/app/config/app.config"
import { Copy } from "lucide-react"
import { buildDiagnostics, formatDiagnostics } from "@/shared/services/diagnostics"
import { Button, Separator, toast } from "@/shared/components/ui"
import { formatNumber } from "@/shared/helpers/format.helper"
import { useT } from "@/shared/i18n"
import { Row } from "./parts"

/** About: the app, its version, and the open project (name, where it is stored, how many photos). */
export function AboutSection() {
  const t = useT()
  const projectName = useAppStore(s => s.catalog.projectName)
  const projectMode = useAppStore(s => s.catalog.projectMode)
  const imageCount = useAppStore(s => s.catalog.images.length)
  const hasProject = useAppStore(s => s.catalog.projectId !== null)
  const locale = useAppStore(s => s.ui.locale)

  /** Builds the diagnostic text and copies it, on this click only; it is never sent anywhere (SRS-FTR-040). */
  const copyDiagnostics = async () => {
    try {
      await navigator.clipboard.writeText(formatDiagnostics(await buildDiagnostics()))
      toast({ type: "success", title: t("settings.about-section.diagnostics-copied") })
    } catch {
      toast({ type: "error", title: t("settings.about-section.diagnostics-failed") })
    }
  }

  return (
    <div className="space-y-3">
      <Row label={t("settings.general-section.application")} value={APP_NAME} />
      <Row label={t("common.version")} value={APP_VERSION} />
      <Row label={t("settings.about-section.database-format")} value={DB_VERSION} />
      <Separator />
      {hasProject ? (
        <>
          <Row label={t("settings.general-section.project")} value={projectName} />
          <Row
            label={t("settings.general-section.storage-mode")}
            value={t(
              projectMode === "directory"
                ? "settings.about-section.storage-folder"
                : "settings.about-section.storage-opfs"
            )}
          />
          <Row label={t("settings.general-section.photos")} value={formatNumber(imageCount, locale)} />
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{t("settings.general-section.no-project-open")}</p>
      )}
      <Separator />
      <p className="text-sm text-foreground">{t("settings.about-section.rona-is-a-fully")}</p>
      <p className="text-sm text-muted-foreground">{t("settings.about-section.your-photos-never-leave")}</p>
      <Button
        variant="outlined"
        size="small"
        prependIcon={<Copy aria-hidden="true" />}
        onClick={() => void copyDiagnostics()}
      >
        {t("settings.about-section.copy-diagnostics")}
      </Button>
    </div>
  )
}
