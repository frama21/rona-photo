import { useAppStore } from "@/app/stores"
import { APP_VERSION } from "@/app/config"
import { Button } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { PrivacyNote } from "./PrivacyNote"

/** UID §14.1: "Footer: Links to help, settings, about" — About and the version. */
export function WelcomeFooter() {
  const t = useT()
  return (
    <footer className="mt-2 [@media(min-height:600px)]:absolute [@media(min-height:600px)]:inset-x-4 [@media(min-height:600px)]:bottom-[calc(1rem+env(safe-area-inset-bottom))] [@media(min-height:600px)]:mt-0 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-center text-xs text-muted-foreground">
      {/* Design guide Launcher: dots between the items; on a narrow screen the sentence has a line of its own. */}
      <div className="w-full sm:w-auto">
        <PrivacyNote />
      </div>
      <span aria-hidden="true" className="hidden sm:inline">
        ·
      </span>
      <Button
        variant="text"
        size="small"
        onClick={() => useAppStore.getState().ui.openModal("settings", { section: "about" })}
        className="-my-2 h-auto px-0 text-xs font-normal text-muted-foreground hover:bg-transparent pointer-fine:hover:text-foreground"
      >
        {t("welcome.welcome-page.about")}
      </Button>
      <span aria-hidden="true">·</span>
      <span>v{APP_VERSION}</span>
    </footer>
  )
}
