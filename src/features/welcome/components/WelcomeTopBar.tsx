import { CircleHelp, Settings } from "lucide-react"
import { hasModal, useAppStore } from "@/app/stores"
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuShortcut,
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
        {/* Help: desktop only (design guide TopBar, RONA 2026-12-14); on a phone About and diagnostics live in Settings. */}
        <span className="inline-flex max-md:hidden">
          <DropdownMenu>
            <IconTooltip label={t("common.help")}>
              <DropdownMenuTrigger
                render={<Button variant="text" size="small" label={t("common.help")} icon={<CircleHelp />} />}
              />
            </IconTooltip>
            <DropdownMenuContent align="end">
              {/* Keyboard shortcuts mean nothing on a phone or touch tablet: desktop only. */}
              {hasModal("shortcuts-help") && (
                <DropdownMenuItem className="hidden md:flex" onSelect={() => openModal("shortcuts-help")}>
                  {t("common.keyboard-shortcuts")}
                  <DropdownMenuShortcut>?</DropdownMenuShortcut>
                </DropdownMenuItem>
              )}
              {hasModal("diagnostics") && (
                <DropdownMenuItem onSelect={() => openModal("diagnostics")}>
                  {t("common.copy-diagnostics")}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={() => openModal("settings", { section: "about" })}>
                {t("common.about-app")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </span>
        <IconTooltip label={t("common.settings")}>
          <Button
            variant="text"
            size="small"
            label={t("common.settings")}
            data-preload="settings"
            onClick={() => openModal("settings")}
            icon={<Settings />}
          />
        </IconTooltip>
      </div>
    </>
  )
}
