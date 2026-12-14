import { useAppStore, hasModal } from "@/app/stores"
import { APP_NAME, APP_VERSION, DB_VERSION } from "@/app/config"
import { Copy, Workflow } from "lucide-react"
import { Button, Separator } from "@/shared/components/ui"
import { formatNumber } from "@/shared/helpers"
import { useT } from "@/shared/i18n"
import { Row } from "./Parts"

/**
 * About: the app, its version, the open project (name, where it is stored, how many photos), the privacy note, and two
 * actions: the suite workflow (moved here from the Help menu, design guide SettingsDialog, RONA 2026-12-14) and the
 * diagnostic info.
 */
export function AboutSection() {
  const t = useT()
  const projectName = useAppStore(s => s.catalog.projectName)
  const projectMode = useAppStore(s => s.catalog.projectMode)
  const imageCount = useAppStore(s => s.catalog.images.length)
  const hasProject = useAppStore(s => s.catalog.projectId !== null)
  const locale = useAppStore(s => s.ui.locale)

  return (
    <div className="space-y-4">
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
      <div className="space-y-1">
        <p className="text-sm text-foreground">{t("settings.about-section.rona-is-a-fully")}</p>
        <p className="text-sm text-muted-foreground">{t("settings.about-section.your-photos-never-leave")}</p>
      </div>
      <Separator />
      {/* Two actions side by side; on a phone each takes half the row. */}
      <div className="flex flex-wrap gap-2">
        {hasModal("suite-workflow") && (
          <Button
            variant="outlined"
            size="small"
            className="max-md:flex-1"
            prependIcon={<Workflow aria-hidden="true" />}
            onClick={() => useAppStore.getState().ui.openModal("suite-workflow")}
          >
            {t("common.suite-workflow")}
          </Button>
        )}
        <Button
          variant="outlined"
          size="small"
          className="max-md:flex-1"
          prependIcon={<Copy aria-hidden="true" />}
          onClick={() => useAppStore.getState().ui.openModal("diagnostics")}
        >
          {t("settings.about-section.copy-diagnostics")}
        </Button>
      </div>
    </div>
  )
}
