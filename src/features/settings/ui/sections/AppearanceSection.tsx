import { Check, Moon, Sun } from "lucide-react"
import { useAppStore } from "@shared/store"
import type { AccentColor, InterfaceDensity, Theme } from "@shared/store"
import { cn } from "@shared/lib/cn"
import { ToggleGroup, ToggleGroupItem } from "@shared/ui"
import { useT, type MessageKey } from "@shared/i18n"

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
  const density = useAppStore(s => s.ui.density)
  const setDensity = useAppStore(s => s.ui.setDensity)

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

      <span className="block pt-1 text-sm font-medium leading-none">
        {t("settings.appearance-section.interface-density")}
      </span>
      <ToggleGroup
        type="single"
        value={density}
        onValueChange={v => {
          if (v) setDensity(v as InterfaceDensity)
        }}
        aria-label={t("settings.appearance-section.interface-density")}
        className="justify-start"
      >
        <ToggleGroupItem value="compact" className="text-xs">
          {t("settings.appearance-section.compact")}
        </ToggleGroupItem>
        <ToggleGroupItem value="normal" className="text-xs">
          {t("settings.appearance-section.normal")}
        </ToggleGroupItem>
      </ToggleGroup>
      <p className="text-xs text-muted-foreground">
        {t("settings.appearance-section.compact-tightens-spacing-and")}
      </p>
    </div>
  )
}
