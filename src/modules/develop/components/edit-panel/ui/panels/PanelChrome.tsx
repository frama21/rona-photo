import { RotateCcw } from "lucide-react"
import { cn } from "@/shared/helpers/cn.helper"
import { PANEL_LABELS, type PanelKey } from "@/shared/entities/edit-settings"
import { Button, ChipTabs, Tooltip, TooltipContent, TooltipTrigger } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../../stores/editor.store"

/** Right-aligned action row shown at the top of each panel's content. */
export function PanelActions(props: { children?: React.ReactNode; panel: PanelKey }): React.JSX.Element {
  const { children, panel } = props
  return (
    <div className="mb-1.5 flex items-center justify-end gap-1 pointer-coarse:-my-1 pointer-coarse:mb-0">
      {children}
      <ResetPanelButton panel={panel} />
    </div>
  )
}

export function ResetPanelButton(props: { panel: PanelKey; className?: string }): React.JSX.Element {
  const t = useT()

  const { panel } = props
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className={cn("h-6 w-6", props.className)}
            aria-label={t("develop.panel-chrome.reset", { panel: PANEL_LABELS[panel] })}
            onClick={() => useEditorStore.getState().resetPanelSettings(panel)}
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
function GroupHeading(props: { children: React.ReactNode }): React.JSX.Element {
  return (
    <p className="mb-1 mt-2.5 text-xs font-medium uppercase tracking-wider text-muted-foreground">
      {props.children}
    </p>
  )
}

interface PanelSection {
  value: string
  label: string
  content: React.ReactNode
  /** Desktop only: set false for a leading section that has no heading of its own. */
  heading?: boolean
}

/**
 * A panel's sub-sections: stacked under headings on desktop, one at a time behind chips on mobile (`compact`) so the
 * user taps a chip instead of scrolling past the others (UID §8.2).
 */
export function PanelSections(props: {
  sections: PanelSection[]
  compact: boolean
  label: string
  /** Mobile: the panel's reset sits at the end of the chip row instead of on a row of its own. */
  panel?: PanelKey
}): React.JSX.Element {
  const { sections, compact, label, panel } = props
  if (compact)
    return (
      <ChipTabs
        aria-label={label}
        tabs={sections}
        trailing={
          panel ? <ResetPanelButton panel={panel} className="shrink-0 pointer-coarse:size-8" /> : undefined
        }
      />
    )
  return (
    <>
      {sections.map(section => (
        <div key={section.value}>
          {section.heading === false ? null : <GroupHeading>{section.label}</GroupHeading>}
          {section.content}
        </div>
      ))}
    </>
  )
}

/** Muted caption line for hints / phase notes. */
export function PanelCaption(props: { children: React.ReactNode }): React.JSX.Element {
  return <p className="mt-1.5 text-xs leading-snug text-muted-foreground">{props.children}</p>
}
