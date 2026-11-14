import { Info } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { APP_VERSION } from "@/app/config/app.config"
import { Button } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/** UID §14.1: "Footer: Links to help, settings, about" — About and the version. */
export function WelcomeFooter() {
  const t = useT()
  return (
    <footer className="flex items-center gap-2 text-xs text-muted-foreground">
      <Button
        variant="text"
        size="small"
        onClick={() => useAppStore.getState().ui.openModal("settings", { section: "about" })}
        className="gap-1.5 text-xs text-muted-foreground"
      >
        <Info aria-hidden="true" /> {t("welcome.welcome-page.about")}
      </Button>
      <span>v{APP_VERSION}</span>
    </footer>
  )
}
