/** Mobile Develop bottom toolbar (<md; UID §8.2): horizontal tool sections. */
import type { LucideIcon } from "lucide-react"
import { Crop as CropIcon, Layers, Palette, SlidersHorizontal, Sparkles, Sun, WandSparkles } from "lucide-react"
import { useAppStore } from "@shared/store"
import { useT, type MessageKey } from "@shared/i18n"
import { cn } from "@shared/lib/cn"

export interface MobileToolbarProps {
  activeSection: string
  onSectionChange: (section: string) => void
}

interface SectionDef {
  id: string
  labelKey: MessageKey
  icon: LucideIcon
  sheet: "tools" | "masks" | "presets"
}

const SECTIONS: SectionDef[] = [
  { id: "light", labelKey: "develop.panel.light", icon: Sun, sheet: "tools" },
  { id: "color", labelKey: "common.color", icon: Palette, sheet: "tools" },
  { id: "effects", labelKey: "develop.panel.effects", icon: Sparkles, sheet: "tools" },
  { id: "detail", labelKey: "common.detail", icon: SlidersHorizontal, sheet: "tools" },
  { id: "masks", labelKey: "develop.panel.masks", icon: Layers, sheet: "masks" },
  { id: "presets", labelKey: "common.presets", icon: WandSparkles, sheet: "presets" },
  { id: "crop", labelKey: "develop.panel.crop", icon: CropIcon, sheet: "tools" }
]

export function MobileToolbar({ activeSection, onSectionChange }: MobileToolbarProps) {
  const t = useT()
  const sheet = useAppStore(s => s.ui.mobileBottomSheet)

  const isActive = (section: SectionDef) =>
    sheet !== "none" && section.sheet === sheet && (section.sheet !== "tools" || activeSection === section.id)

  const activate = (section: SectionDef) => {
    const st = useAppStore.getState()
    // Re-tapping the active section closes the panel — and exits the crop tool
    // so its viewer overlay doesn't linger after the sheet is gone.
    if (isActive(section)) {
      st.ui.setMobileBottomSheet("none")
      st.editor.setActiveTool("none")
      return
    }
    onSectionChange(section.id)
    // Only Crop drives a viewer tool; switching to any other section clears it,
    // so the crop overlay never survives a section change.
    st.editor.setActiveTool(section.id === "crop" ? "crop" : "none")
    st.ui.setMobileBottomSheet(section.sheet)
  }

  // Outer scrolls only when the row can't fit; the `mx-auto w-max` inner track
  // centers the items whenever they do fit (UID §8.2 "rata tengah").
  return (
    <div className="no-scrollbar flex h-[calc(3.5rem+env(safe-area-inset-bottom))] shrink-0 items-center overflow-x-auto border-t border-panel-border bg-toolbar pb-[env(safe-area-inset-bottom)] md:hidden">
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
