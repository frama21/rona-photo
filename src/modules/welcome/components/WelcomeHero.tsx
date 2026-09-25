import { LumenMark, LumenWordmark } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/** The mark, the wordmark heading and the tagline. */
export function WelcomeHero() {
  const t = useT()
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <LumenMark size={64} className="animate-iris" />
      <h1 className="animate-rise [animation-delay:80ms]">
        <span className="sr-only">{t("welcome.welcome-page.lumen")}</span>
        <LumenWordmark height={28} decorative />
      </h1>
      <p className="animate-rise max-w-md text-sm text-muted-foreground [animation-delay:160ms]">
        {t("welcome.welcome-page.professional-photo-editing-in")}
      </p>
    </div>
  )
}
