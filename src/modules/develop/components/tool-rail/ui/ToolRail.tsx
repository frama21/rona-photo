/**
 * Develop tool rail (UI/UX §5.2) — desktop only. Crop, Healing, Masking and Presets open their panel in the right
 * column (the edit sections come back with "Edit"); pressed = that panel is open. One tab stop with arrow-key
 * navigation (toolbar pattern, SRS-CTL-018).
 */
import { labelOf } from "../../../helpers/labels.helper"
import type { LucideIcon } from "lucide-react"
import { Bandage, Crop as CropIcon, Layers, SlidersHorizontal, Sparkles } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { useRovingFocus } from "@/shared/components/a11y"
import { Toggle, Tooltip, TooltipContent, TooltipTrigger, Kbd } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

interface RailTool {
  id: string
  label: string
  icon: LucideIcon
  kbd?: string
}

const TOOLS: RailTool[] = [
  { id: "edit", label: "Edit", icon: SlidersHorizontal },
  { id: "crop", label: "Crop & Straighten", icon: CropIcon, kbd: "R" },
  { id: "retouch", label: "Healing", icon: Bandage, kbd: "Q" },
  { id: "masking", label: "Masking", icon: Layers, kbd: "K" },
  { id: "presets", label: "Presets", icon: Sparkles }
]

export function ToolRail(): React.JSX.Element {
  const t = useT()

  const open = useAppStore(s => s.ui.openPanels[0] ?? "")
  const setOpenPanels = useAppStore(s => s.ui.setOpenPanels)
  const roving = useRovingFocus<HTMLDivElement>({ orientation: "vertical" })
  const isEdit = !TOOLS.some(t => t.id !== "edit" && t.id === open)

  return (
    <div
      role="toolbar"
      aria-label={t("develop.tool-rail.tools")}
      aria-orientation="vertical"
      {...roving}
      className="hidden w-12 shrink-0 flex-col items-center gap-1 border-r border-panel-border bg-toolbar py-2 md:flex"
    >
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
                  className="size-9 p-0"
                >
                  <Icon aria-hidden="true" />
                </Toggle>
              }
            />
            <TooltipContent side="right" className="flex items-center gap-1.5">
              {labelOf(t, label)}
              {kbd ? <Kbd>{kbd}</Kbd> : null}
            </TooltipContent>
          </Tooltip>
        )
      })}
    </div>
  )
}
