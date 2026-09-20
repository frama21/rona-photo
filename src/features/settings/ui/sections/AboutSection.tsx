import { APP_VERSION, DB_VERSION } from "@shared/config/constants"
import { Separator } from "@shared/ui"
import { Row } from "./parts"
import { useT } from "@shared/i18n"

export function AboutSection() {
  const t = useT()

  return (
    <div className="space-y-3">
      <Row label={t("settings.about-section.version")} value={APP_VERSION} />
      <Row label={t("settings.about-section.database-format")} value={DB_VERSION} />
      <Separator />
      <p className="text-sm text-foreground">{t("settings.about-section.lumen-is-a-fully")}</p>
      <p className="text-sm text-muted-foreground">{t("settings.about-section.your-photos-never-leave")}</p>
    </div>
  )
}
