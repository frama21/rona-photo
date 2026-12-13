import { PanelRight } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { Button, IconTooltip } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/**
 * Opens and closes the floating right panel (design guide, AppShell): only between 1024 and 1079 px, where the panel is
 * not beside the canvas. Place it in the canvas toolbar.
 */
export function PanelToggle({ className }: Readonly<{ className?: string }>) {
  const t = useT()
  const open = useAppStore(s => s.ui.rightPanelFloating)
  const toggle = useAppStore(s => s.ui.toggleRightPanelFloating)
  const label = open ? t("common.hide-side-panel") : t("common.show-side-panel")
  return (
    <span className={className ?? "hidden md:inline-flex wide:hidden"}>
      <IconTooltip label={label} side="top">
        <Button
          variant="text"
          size="small"
          className="h-7 w-7"
          label={label}
          aria-pressed={open}
          onClick={toggle}
          icon={<PanelRight aria-hidden="true" />}
        />
      </IconTooltip>
    </span>
  )
}
