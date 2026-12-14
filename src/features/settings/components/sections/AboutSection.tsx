import type { ReactNode } from "react"
import { useAppStore, hasModal, promptInstall, useInstallStore } from "@/app/stores"
import { APP_NAME, APP_VERSION, DB_VERSION, REPO_URL } from "@/app/config"
import { Copy, Download, Workflow } from "lucide-react"
import { Button, buttonVariants, GithubIcon, IconTooltip, toast } from "@/shared/components/ui"
import { formatNumber } from "@/shared/helpers"
import { useT } from "@/shared/i18n"

/** One label and value line; the lines of a group sit 10 px apart (as NATA's About). */
function Row({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5 text-sm first:pt-0 last:pb-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="min-w-0 truncate text-right text-foreground">{children}</span>
    </div>
  )
}

/**
 * About, laid out as NATA's (design guide SettingsDialog, 2026-12-14): app, project, privacy and the actions as groups,
 * split by a line. Actions: the suite workflow, Install RONA (until installed), the diagnostic info and GitHub.
 */
export function AboutSection() {
  const t = useT()
  const projectName = useAppStore(s => s.catalog.projectName)
  const projectMode = useAppStore(s => s.catalog.projectMode)
  const imageCount = useAppStore(s => s.catalog.images.length)
  const hasProject = useAppStore(s => s.catalog.projectId !== null)
  const locale = useAppStore(s => s.ui.locale)
  const installed = useInstallStore(s => s.installed)

  return (
    <div className="grid gap-4">
      <div className="border-b border-border pb-4">
        <Row label={t("settings.general-section.application")}>{APP_NAME}</Row>
        <Row label={t("common.version")}>{APP_VERSION}</Row>
        <Row label={t("settings.about-section.database-format")}>{DB_VERSION}</Row>
      </div>
      <div className="border-b border-border pb-4">
        {hasProject ? (
          <>
            <Row label={t("settings.general-section.project")}>{projectName}</Row>
            <Row label={t("settings.general-section.storage-mode")}>
              {t(
                projectMode === "directory"
                  ? "settings.about-section.storage-folder"
                  : "settings.about-section.storage-opfs"
              )}
            </Row>
            <Row label={t("settings.general-section.photos")}>{formatNumber(imageCount, locale)}</Row>
          </>
        ) : (
          <Row label={t("settings.general-section.project")}>{t("settings.general-section.no-project-open")}</Row>
        )}
      </div>
      <div className="grid gap-1 border-b border-border pb-4">
        <p className="text-sm text-foreground">{t("settings.about-section.rona-is-a-fully")}</p>
        <p className="text-sm text-muted-foreground">{t("settings.about-section.your-photos-never-leave")}</p>
      </div>
      {/* The actions side by side, wrapping on a narrow screen; on a phone each takes half the row. */}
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
        {!installed && (
          <Button
            variant="outlined"
            size="small"
            className="max-md:flex-1"
            prependIcon={<Download aria-hidden="true" />}
            onClick={() =>
              // Without the browser's offer, say where its own install option is.
              void promptInstall().then(shown => {
                if (!shown) toast({ type: "info", title: t("settings.about-section.install-hint") })
              })
            }
          >
            {t("settings.about-section.install")}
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
        {/* The source repository, in a new tab (design guide SettingsDialog, RONA 2026-12-14). */}
        <IconTooltip label={t("common.github")}>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t("common.github")}
            className={buttonVariants({ variant: "outlined", size: "small", iconOnly: true })}
          >
            <GithubIcon />
          </a>
        </IconTooltip>
      </div>
    </div>
  )
}
