import { RonaMark, RonaWordmark } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/** The mark, the wordmark heading and the tagline. */
export function WelcomeHero() {
  const t = useT()
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <RonaMark size={64} className="animate-rise" pieceClassName="animate-piece-in" />
      <h1 className="animate-rise [animation-delay:60ms]">
        <span className="sr-only">{t("welcome.welcome-page.rona")}</span>
        <RonaWordmark height={23} decorative />
      </h1>
      <p className="animate-rise max-w-md text-sm text-muted-foreground [animation-delay:120ms]">
        {t("welcome.welcome-page.professional-photo-editing-in")}
      </p>
    </div>
  )
}
