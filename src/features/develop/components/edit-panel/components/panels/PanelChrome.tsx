import { RotateCcw } from "lucide-react"
import { cn } from "@/shared/helpers/cn.helpers"
import type { PanelKey } from "@/shared/entities/edit-settings"
import { Button, ChipTabs, Tooltip, TooltipContent, TooltipTrigger } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useEditorStore } from "../../../../stores/editor.store"
import type { PanelSection } from "../../types/panel-chrome.types"
import { panelKeyLabel } from "../../helpers/panel-key-label.helpers"

/**
 * Action row shown at the top of each panel's content: `leading` at the start, then the actions and the panel reset
 * at the end (Light: `[Auto] … [Curve] [Reset]`).
 */
export function PanelActions(
  props: Readonly<{ children?: React.ReactNode; leading?: React.ReactNode; panel: PanelKey }>
): React.JSX.Element {
  const { children, leading, panel } = props
  return (
    <div className="mb-1.5 flex items-center justify-end gap-1 pointer-coarse:-my-1 pointer-coarse:mb-0">
      {leading ? <div className="mr-auto flex items-center">{leading}</div> : null}
      {children}
      <ResetPanelButton panel={panel} />
    </div>
  )
}

/** Reset-panel icon button (sized to the 24 px row, 44 px hit area on touch). */
export function ResetPanelButton(props: Readonly<{ panel: PanelKey; className?: string }>): React.JSX.Element {
  const t = useT()

  const { panel } = props
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="text"
            size="small"
            className={cn("h-6 w-6", props.className)}
            label={t("develop.panel-chrome.reset", { panel: panelKeyLabel(t, panel) })}
            onClick={() => useEditorStore.getState().resetPanelSettings(panel)}
            icon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
          />
        }
      />
      <TooltipContent side="left" className="text-xs">
        {t("develop.panel-chrome.reset-tooltip", { panel: panelKeyLabel(t, panel) })}
      </TooltipContent>
    </Tooltip>
  )
}

/**
 * Sub-group heading inside a panel, in the same style as the Color Mix / Grading accordion triggers. The panel's
 * reset, when given, sits at the end of this row instead of on a row of its own.
 */
function GroupHeading(props: Readonly<{ children: React.ReactNode; reset?: PanelKey }>): React.JSX.Element {
  return (
    <div className="mt-2 mb-1 flex min-h-8 items-center gap-1 pointer-coarse:min-h-10">
      <h3 className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{props.children}</h3>
      {props.reset ? <ResetPanelButton panel={props.reset} /> : null}
    </div>
  )
}

/**
 * A panel's sub-sections: stacked under headings on desktop, one at a time behind chips on mobile (`compact`) so the
 * user taps a chip instead of scrolling past the others (UID §8.2).
 */
export function PanelSections(
  props: Readonly<{
    sections: PanelSection[]
    compact: boolean
    label: string
    /** Mobile: the panel's reset sits at the end of the chip row instead of on a row of its own. */
    panel?: PanelKey
  }>
): React.JSX.Element {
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
      {sections.map((section, i) => (
        <div key={section.value}>
          {section.heading === false ? null : (
            // The panel reset rides on the first heading; a panel with no heading keeps its own action row.
            <GroupHeading reset={i === sections.findIndex(x => x.heading !== false) ? panel : undefined}>
              {section.label}
            </GroupHeading>
          )}
          {section.content}
        </div>
      ))}
    </>
  )
}

/** Muted caption line for hints / phase notes. */
export function PanelCaption(props: Readonly<{ children: React.ReactNode }>): React.JSX.Element {
  return <p className="mt-1.5 text-xs leading-snug text-muted-foreground">{props.children}</p>
}
