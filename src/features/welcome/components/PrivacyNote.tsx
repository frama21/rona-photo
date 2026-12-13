import { useT } from "@/shared/i18n"

/** "Your photos never leave your device." */
export function PrivacyNote() {
  const t = useT()
  return <p className="text-xs text-muted-foreground">{t("welcome.welcome-page.your-photos-never-leave")}</p>
}
