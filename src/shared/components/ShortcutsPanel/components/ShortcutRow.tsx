import { useAppStore } from "@/app/stores"
import { effectiveShortcut, type ShortcutDef, SHORTCUTS } from "@/app/config"
import { cn } from "@/shared/helpers"
import { useT } from "@/shared/i18n"
import { useShortcutsHelpStore } from "../stores"
import type { ShortcutRowProps } from "../types"
import { ShortcutKeys } from "./ShortcutKeys"

/** One action: its name, context and custom mark, and its binding (click to rebind). */
export function ShortcutRow({ action }: Readonly<ShortcutRowProps>) {
  const t = useT()
  const override = useAppStore(s => s.ui.shortcutOverrides[action])
  const isCapturing = useShortcutsHelpStore(s => s.capturing === action)
  const def: ShortcutDef = effectiveShortcut(SHORTCUTS[action], override)
  const custom = !!override
  return (
    <li className="flex min-h-9 items-center justify-between gap-4 border-b border-border/60 py-2 text-sm last:border-b-0">
      <span className="min-w-0">
        <span className="block text-foreground">{t(`shortcuts.action.${action}`)}</span>
        {/* Where it works and whether it was rebound: one 12 px line under the name (design guide ShortcutHelp). */}
        {(def.context || custom) && (
          <span className="mt-0.5 flex gap-1.5 text-xs">
            {def.context && (
              <span className="text-muted-foreground">
                {def.context === "develop" ? t("common.develop") : t("shell.top-navbar.library")}
              </span>
            )}
            {custom && <span className="text-accent-strong">{t("shortcuts.shortcuts-help-dialog.custom")}</span>}
          </span>
        )}
      </span>
      <button
        type="button"
        onClick={() => useShortcutsHelpStore.getState().setCapturing(isCapturing ? null : action)}
        className={cn(
          "shrink-0 rounded px-1.5 py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          isCapturing ? "ring-2 ring-selection" : "hover:bg-surface-hover"
        )}
      >
        {/* The name keeps the visible keys (WCAG 2.5.3 label in name): the purpose is read first, then the keys. */}
        <span className="sr-only">
          {t("shortcuts.shortcuts-help-dialog.rebind", { action: t(`shortcuts.action.${action}`) })}{" "}
        </span>
        {isCapturing ? (
          <span className="text-xs italic text-muted-foreground">
            {t("shortcuts.shortcuts-help-dialog.press-keys-esc")}
          </span>
        ) : (
          <ShortcutKeys def={def} />
        )}
      </button>
    </li>
  )
}
