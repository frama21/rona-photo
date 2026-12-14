import { CircleHelp, Settings } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { REPO_URL } from "@/app/config"
import { Button, buttonVariants, GithubIcon, IconTooltip } from "@/shared/components/ui"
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
        {/* GitHub: Welcome only, before Help, on desktop and phone (design guide TopBar, RONA 2026-12-14). */}
        <IconTooltip label={t("common.github")}>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t("common.github")}
            className={buttonVariants({ variant: "text", size: "small", iconOnly: true })}
          >
            <GithubIcon />
          </a>
        </IconTooltip>
        {/* Help: desktop only, opens Settings on Shortcuts (design guide TopBar, RONA 2026-12-14); About, diagnostics and
            the suite workflow live in Settings > About. */}
        <span className="inline-flex max-md:hidden">
          <IconTooltip label={t("common.keyboard-shortcuts")}>
            <Button
              variant="text"
              size="small"
              label={t("common.keyboard-shortcuts")}
              aria-haspopup="dialog"
              data-preload="settings"
              onClick={() => openModal("settings", { section: "shortcuts" })}
              icon={<CircleHelp />}
            />
          </IconTooltip>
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
