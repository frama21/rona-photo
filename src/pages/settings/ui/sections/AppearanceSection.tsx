import { Check, Moon, Sun } from "lucide-react"
import { useAppStore } from "@shared/store"
import type { AccentColor, InterfaceDensity, Theme } from "@shared/store"
import { cn } from "@shared/lib/cn"
import { ToggleGroup, ToggleGroupItem } from "@shared/ui"

// Each swatch reads the single --selection-<id> token from tokens.css (no
// duplicated literals), so the picker can't drift from the live accent. Amber is
// first — it is LUMEN's default accent and matches the primary sodium.
const ACCENTS: Array<{ id: AccentColor; label: string }> = [
  { id: "amber", label: "Amber" },
  { id: "blue", label: "Blue" },
  { id: "violet", label: "Violet" },
  { id: "emerald", label: "Emerald" },
  { id: "rose", label: "Rose" }
]

export function AppearanceSection() {
  const theme = useAppStore(s => s.ui.theme)
  const setTheme = useAppStore(s => s.ui.setTheme)
  const accentColor = useAppStore(s => s.ui.accentColor)
  const setAccentColor = useAppStore(s => s.ui.setAccentColor)
  const density = useAppStore(s => s.ui.density)
  const setDensity = useAppStore(s => s.ui.setDensity)

  return (
    <div className="space-y-3">
      <span id="settings-theme-label" className="text-sm font-medium leading-none">
        Theme
      </span>
      <ToggleGroup
        type="single"
        value={theme}
        onValueChange={v => {
          if (v) setTheme(v as Theme)
        }}
        aria-label="Theme"
        className="justify-start"
      >
        <ToggleGroupItem value="light" aria-label="Light theme" className="gap-1.5 text-xs">
          <Sun className="size-4" /> Light
        </ToggleGroupItem>
        <ToggleGroupItem value="dark" aria-label="Dark theme" className="gap-1.5 text-xs">
          <Moon className="size-4" /> Dark
        </ToggleGroupItem>
      </ToggleGroup>

      <span className="block pt-1 text-sm font-medium leading-none">Accent color</span>
      <div role="radiogroup" aria-label="Accent color" className="flex items-center gap-2">
        {ACCENTS.map(accent => {
          const selected = accent.id === accentColor
          return (
            <button
              key={accent.id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={accent.label}
              title={accent.label}
              onClick={() => setAccentColor(accent.id)}
              className={cn(
                "flex size-7 items-center justify-center rounded-full transition-shadow",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                selected && "ring-2 ring-foreground ring-offset-2 ring-offset-background"
              )}
              style={{ backgroundColor: `hsl(var(--selection-${accent.id}))` }}
            >
              {selected && <Check className="size-4 text-white" aria-hidden="true" />}
            </button>
          )
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        Tints selection rings, the active sidebar row, and drop targets.
      </p>

      <span className="block pt-1 text-sm font-medium leading-none">Interface density</span>
      <ToggleGroup
        type="single"
        value={density}
        onValueChange={v => {
          if (v) setDensity(v as InterfaceDensity)
        }}
        aria-label="Interface density"
        className="justify-start"
      >
        <ToggleGroupItem value="compact" className="text-xs">
          Compact
        </ToggleGroupItem>
        <ToggleGroupItem value="normal" className="text-xs">
          Normal
        </ToggleGroupItem>
      </ToggleGroup>
      <p className="text-xs text-muted-foreground">
        Compact tightens spacing and type so more of a panel fits on screen.
      </p>
    </div>
  )
}
