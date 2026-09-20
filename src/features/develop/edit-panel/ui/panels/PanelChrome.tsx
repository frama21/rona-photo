import { RotateCcw } from "lucide-react"
import { useAppStore } from "@shared/store"
import { PANEL_LABELS, type PanelKey } from "@engine/domain/edit-settings"
import { Button, Tooltip, TooltipContent, TooltipTrigger } from "@shared/ui"
import { useT } from "@shared/i18n"

/** Right-aligned action row shown at the top of each panel's content. */
export function PanelActions(props: { children?: React.ReactNode; panel: PanelKey }): React.JSX.Element {
  const { children, panel } = props
  return (
    <div className="mb-1.5 flex items-center justify-end gap-1">
      {children}
      <ResetPanelButton panel={panel} />
    </div>
  )
}

export function ResetPanelButton(props: { panel: PanelKey }): React.JSX.Element {
  const t = useT()

  const { panel } = props
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6"
            aria-label={t("develop.panel-chrome.reset", { panel: PANEL_LABELS[panel] })}
            onClick={() => useAppStore.getState().editor.resetPanelSettings(panel)}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        }
      />
      <TooltipContent side="left" className="text-xs">
        {t("develop.panel-chrome.reset-tooltip", { panel: PANEL_LABELS[panel] })}
      </TooltipContent>
    </Tooltip>
  )
}

/** Small uppercase group heading inside a panel. */
export function GroupHeading(props: { children: React.ReactNode }): React.JSX.Element {
  return (
    <p className="mb-1 mt-2.5 text-xs font-medium uppercase tracking-wider text-muted-foreground/70">
      {props.children}
    </p>
  )
}

/** Muted caption line for hints / phase notes. */
export function PanelCaption(props: { children: React.ReactNode }): React.JSX.Element {
  return <p className="mt-1.5 text-xs leading-snug text-muted-foreground/70">{props.children}</p>
}
