import { CircleHelp, Settings } from "lucide-react"
import { useAppStore } from "@/app/stores"
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  IconTooltip
} from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/** Help and Settings, top-right as on every screen (WCAG 3.2.6), with the installed app's title-bar drag strip. */
export function WelcomeTopBar() {
  const t = useT()
  const openModal = useAppStore(s => s.ui.openModal)
  return (
    <>
      {/* Title-bar drag strip for the installed desktop app (Window Controls Overlay); zero height otherwise. */}
      <div
        aria-hidden="true"
        className="titlebar-drag absolute inset-x-0 top-0 h-[env(titlebar-area-height,0px)]"
      />
      <div className="titlebar-right absolute top-[calc(0.5rem+env(safe-area-inset-top))] flex items-center gap-1">
        <DropdownMenu>
          <IconTooltip label={t("common.help")}>
            <DropdownMenuTrigger
              render={
                <Button variant="ghost" size="icon" aria-label={t("common.help")}>
                  <CircleHelp />
                </Button>
              }
            />
          </IconTooltip>
          <DropdownMenuContent align="end">
            {/* Keyboard shortcuts mean nothing on a phone or touch tablet: desktop only. */}
            <DropdownMenuItem className="hidden md:flex" onSelect={() => openModal("shortcuts-help")}>
              {t("common.keyboard-shortcuts")}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => openModal("diagnostics")}>
              {t("common.copy-diagnostics")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => openModal("settings", { section: "about" })}>
              {t("welcome.welcome-page.about")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <IconTooltip label={t("common.settings")}>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("common.settings")}
            data-preload="settings"
            onClick={() => openModal("settings")}
          >
            <Settings />
          </Button>
        </IconTooltip>
      </div>
    </>
  )
}
