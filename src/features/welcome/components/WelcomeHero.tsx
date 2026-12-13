import { supportsFileSystemAccess } from "@/core/storage/helpers/filesystem-api.helpers"
import { RonaMark, RonaWordmark } from "@/shared/components/ui"
import { cn } from "@/shared/helpers/cn.helpers"
import { useT } from "@/shared/i18n"

/** The logo, the title and the one-sentence purpose; the left column on a wide screen, the top block on a phone. */
export function WelcomeHero({ className }: Readonly<{ className?: string }>) {
  const t = useT()
  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <div className="animate-rise flex items-center gap-3" aria-hidden="true">
        <RonaMark size={40} pieceClassName="animate-piece-in" />
        <RonaWordmark height={20} decorative />
      </div>
      <div className="flex flex-col gap-3">
        <h1 className="animate-rise font-display text-2xl leading-[30px] @[800px]:text-[28px] @[800px]:leading-8 font-semibold [animation-delay:60ms]">
          <span className="sr-only">{t("welcome.welcome-page.rona")}: </span>
          {t(supportsFileSystemAccess() ? "welcome.welcome-page.title" : "welcome.welcome-page.title-no-folder")}
        </h1>
        <p className="animate-rise max-w-[44ch] text-sm text-muted-foreground [animation-delay:120ms]">
          {t("welcome.welcome-page.professional-photo-editing-in")}
        </p>
      </div>
    </div>
  )
}
