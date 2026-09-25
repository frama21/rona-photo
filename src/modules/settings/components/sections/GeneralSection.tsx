import { useAppStore } from "@/app/stores"
import { APP_NAME, APP_VERSION } from "@/app/config/app.config"
import { useT, LOCALES, type Locale } from "@/shared/i18n"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Separator } from "@/shared/components/ui"
import { Row } from "./parts"
import { formatNumber } from "@/shared/helpers/format.helper"

export function GeneralSection() {
  const projectName = useAppStore(s => s.catalog.projectName)
  const projectMode = useAppStore(s => s.catalog.projectMode)
  const imageCount = useAppStore(s => s.catalog.images.length)
  const hasProject = useAppStore(s => s.catalog.projectId !== null)
  const locale = useAppStore(s => s.ui.locale)
  const setLocale = useAppStore(s => s.ui.setLocale)
  const t = useT()

  return (
    <div className="space-y-3">
      <Row label={t("settings.general-section.application")} value={APP_NAME} />
      <Row label={t("common.version")} value={APP_VERSION} />
      <Separator />
      <div className="flex items-center justify-between gap-3">
        <div>
          <p id="settings-language" className="text-sm font-medium leading-none">
            {t("language.label")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{t("language.description")}</p>
        </div>
        <Select value={locale} onValueChange={v => setLocale(v as Locale)}>
          <SelectTrigger aria-labelledby="settings-language" className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {LOCALES.map(l => (
              <SelectItem key={l} value={l} lang={l}>
                {t(`language.${l}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Separator />
      {hasProject ? (
        <>
          <Row label={t("settings.general-section.project")} value={projectName} />
          <Row
            label={t("settings.general-section.storage-mode")}
            value={projectMode === "directory" ? "Folder-bound" : "Browser storage (OPFS)"}
          />
          <Row label={t("settings.general-section.photos")} value={formatNumber(imageCount, locale)} />
        </>
      ) : (
        <p className="text-sm text-muted-foreground">{t("settings.general-section.no-project-open")}</p>
      )}
    </div>
  )
}
