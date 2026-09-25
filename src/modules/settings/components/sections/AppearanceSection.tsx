import { Check, Moon, Sun } from "lucide-react"
import { useAppStore } from "@/app/stores"
import type { AccentColor, Theme } from "@/app/stores"
import { cn } from "@/shared/helpers/cn.helper"
import { ToggleGroup, ToggleGroupItem } from "@/shared/components/ui"
import { useT, type MessageKey } from "@/shared/i18n"

// Each swatch reads the single --accent-<id> token from tokens.css (no duplicated literals), so the picker can't
// drift from the live accent. Blue is the default (doc 03 §3.2).
const ACCENTS: Array<{ id: AccentColor; labelKey: MessageKey }> = [
  { id: "blue", labelKey: "settings.accent.blue" },
  { id: "violet", labelKey: "settings.accent.violet" },
  { id: "emerald", labelKey: "settings.accent.emerald" },
  { id: "rose", labelKey: "settings.accent.rose" }
]

export function AppearanceSection() {
  const t = useT()

  const theme = useAppStore(s => s.ui.theme)
  const setTheme = useAppStore(s => s.ui.setTheme)
  const accentColor = useAppStore(s => s.ui.accentColor)
  const setAccentColor = useAppStore(s => s.ui.setAccentColor)

  return (
    <div className="space-y-3">
      <span id="settings-theme-label" className="text-sm font-medium leading-none">
        {t("settings.appearance-section.theme")}
      </span>
      <ToggleGroup
        type="single"
        value={theme}
        onValueChange={v => {
          if (v) setTheme(v as Theme)
        }}
        aria-label={t("settings.appearance-section.theme")}
        className="justify-start"
      >
        <ToggleGroupItem
          value="light"
          aria-label={t("settings.appearance-section.light-theme")}
          className="gap-1.5 text-xs"
        >
          <Sun className="size-4" /> {t("settings.appearance-section.light")}
        </ToggleGroupItem>
        <ToggleGroupItem
          value="dark"
          aria-label={t("settings.appearance-section.dark-theme")}
          className="gap-1.5 text-xs"
        >
          <Moon className="size-4" /> {t("settings.appearance-section.dark")}
        </ToggleGroupItem>
      </ToggleGroup>

      <span className="block pt-1 text-sm font-medium leading-none">
        {t("settings.appearance-section.accent-color")}
      </span>
      <div
        role="radiogroup"
        aria-label={t("settings.appearance-section.accent-color")}
        className="flex items-center gap-2"
      >
        {ACCENTS.map(accent => {
          const selected = accent.id === accentColor
          return (
            <button
              key={accent.id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={t(accent.labelKey)}
              title={t(accent.labelKey)}
              onClick={() => setAccentColor(accent.id)}
              className={cn(
                "flex size-7 items-center justify-center rounded-full transition-shadow",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                selected && "ring-2 ring-foreground ring-offset-2 ring-offset-background"
              )}
              style={{ backgroundColor: `var(--accent-${accent.id})` }}
            >
              {selected && <Check className="size-4 text-white" aria-hidden="true" />}
            </button>
          )
        })}
      </div>
      <p className="text-xs text-muted-foreground">{t("settings.appearance-section.tints-selection-rings-the")}</p>
    </div>
  )
}
