import { useAppStore } from "@/app/stores"
import { SHORTCUTS, effectiveShortcut, type ShortcutDef } from "@/app/config/shortcuts.config"
import { cn } from "@/shared/helpers/cn.helpers"
import { useT } from "@/shared/i18n"
import { useShortcutsHelpStore } from "../stores/shortcuts-help.store"
import type { ShortcutRowProps } from "../types/shortcuts-help.types"
import { ShortcutKeys } from "./ShortcutKeys"

/** One action: its name, context and custom mark, and its binding (click to rebind). */
export function ShortcutRow({ action }: Readonly<ShortcutRowProps>) {
  const t = useT()
  const override = useAppStore(s => s.ui.shortcutOverrides[action])
  const isCapturing = useShortcutsHelpStore(s => s.capturing === action)
  const def: ShortcutDef = effectiveShortcut(SHORTCUTS[action], override)
  const custom = !!override
  return (
    <li className="flex items-center justify-between gap-4 text-sm">
      <span className="text-foreground">
        {t(`shortcuts.action.${action}`)}
        {def.context && (
          <span className="ml-1.5 text-xs text-muted-foreground">
            ({def.context === "develop" ? t("common.develop") : t("shell.top-navbar.library")})
          </span>
        )}
        {custom && (
          <span className="ml-1.5 text-xs text-accent-strong">{t("shortcuts.shortcuts-help-dialog.custom")}</span>
        )}
      </span>
      <button
        type="button"
        onClick={() => useShortcutsHelpStore.getState().setCapturing(isCapturing ? null : action)}
        className={cn(
          "rounded px-1.5 py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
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
