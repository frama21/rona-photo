import { Check, Moon, Sun } from "lucide-react"
import { useAppStore } from "@/app/stores"
import type { Theme } from "@/app/stores"
import { cn } from "@/shared/helpers/cn.helpers"
import {
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  SegmentedControl,
  Switch
} from "@/shared/components/ui"
import { getLocales, useT, type Locale } from "@/shared/i18n"
import { ACCENTS } from "./constants/appearance-section.constants"

export function AppearanceSection() {
  const t = useT()

  const theme = useAppStore(s => s.ui.theme)
  const setTheme = useAppStore(s => s.ui.setTheme)
  const accentColor = useAppStore(s => s.ui.accentColor)
  const setAccentColor = useAppStore(s => s.ui.setAccentColor)
  const reduceMotion = useAppStore(s => s.ui.reduceMotion)
  const setReduceMotion = useAppStore(s => s.ui.setReduceMotion)
  const showHints = useAppStore(s => s.ui.showShortcutHints)
  const setShowHints = useAppStore(s => s.ui.setShowShortcutHints)
  const locale = useAppStore(s => s.ui.locale)
  const setLocale = useAppStore(s => s.ui.setLocale)

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p id="settings-language" className="text-sm font-medium leading-none">
            {t("language.label")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{t("language.description")}</p>
        </div>
        <Select value={locale} onValueChange={v => setLocale(v as Locale)}>
          <SelectTrigger size="regular" aria-labelledby="settings-language" className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {getLocales().map(l => (
              <SelectItem key={l} value={l} lang={l}>
                {t(`language.${l}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <Separator />

      <div className="space-y-2">
        <span id="settings-theme-label" className="block text-sm font-medium leading-none">
          {t("settings.appearance-section.theme")}
        </span>
        <SegmentedControl
          label={t("settings.appearance-section.theme")}
          value={theme}
          onChange={v => setTheme(v as Theme)}
          options={[
            {
              value: "light",
              label: t("settings.appearance-section.light"),
              icon: <Sun className="size-4" aria-hidden="true" />
            },
            {
              value: "dark",
              label: t("settings.appearance-section.dark"),
              icon: <Moon className="size-4" aria-hidden="true" />
            }
          ]}
        />
      </div>
      <Separator />

      <div className="space-y-2">
        <span className="block text-sm font-medium leading-none">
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
                {selected && <Check className="size-4 text-brand-ink" aria-hidden="true" />}
              </button>
            )
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          {t("settings.appearance-section.tints-selection-rings-the")}
        </p>
      </div>
      <Separator />

      <div className="flex items-center justify-between gap-3">
        <div>
          <Label htmlFor="reduce-motion" className="text-sm">
            {t("settings.appearance-section.reduce-motion")}
          </Label>
          <p className="text-xs text-muted-foreground">{t("settings.appearance-section.reduce-motion-hint")}</p>
        </div>
        <Switch id="reduce-motion" checked={reduceMotion} onCheckedChange={setReduceMotion} />
      </div>

      {/* Desktop only: a phone has no keyboard, so the legend never shows there. */}
      <Separator className="[@media(pointer:coarse)_and_(hover:none)]:hidden" />
      <div className="flex items-center justify-between gap-3 [@media(pointer:coarse)_and_(hover:none)]:hidden">
        <div>
          <Label htmlFor="shortcut-hints" className="text-sm">
            {t("settings.appearance-section.shortcut-hints")}
          </Label>
          <p className="text-xs text-muted-foreground">{t("settings.appearance-section.shortcut-hints-hint")}</p>
        </div>
        <Switch id="shortcut-hints" checked={showHints} onCheckedChange={setShowHints} />
      </div>
    </div>
  )
}
