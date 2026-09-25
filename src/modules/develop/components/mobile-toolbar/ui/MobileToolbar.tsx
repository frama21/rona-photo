/** Mobile Develop bottom toolbar (<md; UID §8.2): horizontal tool sections. */
import type { LucideIcon } from "lucide-react"
import { Crop as CropIcon, Layers, SlidersHorizontal, WandSparkles } from "lucide-react"
import { useT, type MessageKey } from "@/shared/i18n"
import { cn } from "@/shared/helpers/cn.helper"
import { useDevelopUiStore } from "../../../stores/develop-ui.store"
import { useCloseSheetOnBack } from "../../../hooks/use-close-sheet-on-back.hook"
import { useEditorStore } from "../../../stores/editor.store"

interface MobileToolbarProps {
  activeSection: string
  onSectionChange: (section: string) => void
}

interface SectionDef {
  id: string
  labelKey: MessageKey
  icon: LucideIcon
  sheet: "tools" | "masks" | "presets"
}

/** "Edit" gathers every adjustment panel into one tab; its tools live in the row above (MobileEditTools). */
const SECTIONS: SectionDef[] = [
  { id: "edit", labelKey: "common.edit", icon: SlidersHorizontal, sheet: "tools" },
  { id: "masks", labelKey: "develop.panel.masks", icon: Layers, sheet: "masks" },
  { id: "presets", labelKey: "common.presets", icon: WandSparkles, sheet: "presets" },
  { id: "crop", labelKey: "develop.panel.crop", icon: CropIcon, sheet: "tools" }
]

export function MobileToolbar({ activeSection, onSectionChange }: MobileToolbarProps) {
  const t = useT()
  const sheet = useDevelopUiStore(s => s.mobileBottomSheet)
  useCloseSheetOnBack()

  /**
   * Whether a bottom-bar section is the open one.
   * @param section - The section.
   * @returns True when it is.
   */
  const isActive = (section: SectionDef) =>
    sheet !== "none" && section.sheet === sheet && (section.sheet !== "tools" || activeSection === section.id)

  /**
   * Opens a section's panel, or closes it when it is already open.
   * @param section - The section.
   */
  const activate = (section: SectionDef) => {
    // Re-tapping the active section closes the panel — and exits the crop tool
    // so its viewer overlay doesn't linger after the sheet is gone.
    if (isActive(section)) {
      useDevelopUiStore.getState().setMobileBottomSheet("none")
      useEditorStore.getState().setActiveTool("none")
      // Still report it, so the page resets per-open state (e.g. tucked-away Edit sliders) for the next open.
      onSectionChange(section.id)
      return
    }
    onSectionChange(section.id)
    // Only Crop drives a viewer tool; switching to any other section clears it,
    // so the crop overlay never survives a section change.
    useEditorStore.getState().setActiveTool(section.id === "crop" ? "crop" : "none")
    useDevelopUiStore.getState().setMobileBottomSheet(section.sheet)
  }

  // Outer scrolls only when the row can't fit; the `mx-auto w-max` inner track
  // centers the items whenever they do fit (UID §8.2 "rata tengah").
  return (
    <div className="no-scrollbar flex h-[calc(3rem+env(safe-area-inset-bottom))] shrink-0 items-center overflow-x-auto border-t border-panel-border/40 pb-[env(safe-area-inset-bottom)] md:hidden">
      <div className="mx-auto flex w-max items-center gap-1 px-2">
        {SECTIONS.map(section => {
          const Icon = section.icon
          const active = isActive(section)
          return (
            <button
              key={section.id}
              type="button"
              aria-label={t(section.labelKey)}
              aria-pressed={active}
              onClick={() => activate(section)}
              className={cn(
                "flex h-11 min-w-12 shrink-0 flex-col items-center justify-center gap-0.5 rounded-md px-2 text-xs font-medium transition-colors",
                active
                  ? "bg-surface-hover text-foreground"
                  : "text-muted-foreground hover:bg-surface-hover hover:text-foreground"
              )}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {t(section.labelKey)}
            </button>
          )
        })}
      </div>
    </div>
  )
}
