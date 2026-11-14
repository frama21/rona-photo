/**
 * Develop tool rail (UI/UX §5.2) — desktop only, a centered row between the histogram and the edit sections. Crop, Masking and Presets open their panel in the right
 * column (the edit sections come back with "Edit"); pressed = that panel is open. One tab stop with arrow-key
 * navigation (toolbar pattern, SRS-CTL-018).
 */

import { labelOf } from "../../../helpers/labels.helper"
import { useAppStore } from "@/app/stores"
import { useRovingFocus } from "@/shared/components/a11y"
import { Toggle, Tooltip, TooltipContent, TooltipTrigger, Kbd } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useActiveIndicator } from "../../../hooks/use-active-indicator.hook"
import { TOOLS } from "@/modules/develop/components/tool-rail/constants/tool-rail.constant"

export function ToolRail(): React.JSX.Element {
  const t = useT()

  const open = useAppStore(s => s.ui.openPanels[0] ?? "")
  const setOpenPanels = useAppStore(s => s.ui.setOpenPanels)
  const roving = useRovingFocus<HTMLDivElement>({ orientation: "horizontal" })
  const isEdit = !TOOLS.some(t => t.id !== "edit" && t.id === open)
  const indicator = useActiveIndicator(roving.ref, isEdit ? "edit" : open)

  return (
    <div
      role="toolbar"
      aria-label={t("develop.tool-rail.tools")}
      aria-orientation="horizontal"
      {...roving}
      className="relative flex shrink-0 items-center justify-center gap-1 border-b border-panel-border px-3 py-2"
    >
      {/* One highlight slides to the pressed tool; the buttons themselves only change their icon colour. */}
      {indicator && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-2 h-9 rounded-md bg-accent-soft transition-[left,width] duration-(--dur-slow) ease-(--ease)"
          style={{ left: indicator.left, width: indicator.width }}
        />
      )}
      {TOOLS.map(({ id, label, icon: Icon, kbd }) => {
        const pressed = id === "edit" ? isEdit : open === id
        return (
          <Tooltip key={id}>
            <TooltipTrigger
              render={
                <Toggle
                  data-roving-item=""
                  aria-label={labelOf(t, label)}
                  pressed={pressed}
                  onPressedChange={() => {
                    // Pressing the open tool again returns to the edit sections.
                    if (id === "edit" || open === id) setOpenPanels(["light"])
                    else setOpenPanels([id])
                  }}
                  className="relative z-(--z-sticky) size-9 p-0 data-pressed:bg-transparent"
                >
                  <Icon aria-hidden="true" />
                </Toggle>
              }
            />
            <TooltipContent side="bottom" className="flex items-center gap-1.5">
              {labelOf(t, label)}
              {kbd ? <Kbd>{kbd}</Kbd> : null}
            </TooltipContent>
          </Tooltip>
        )
      })}
    </div>
  )
}
