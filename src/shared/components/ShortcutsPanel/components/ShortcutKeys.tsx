import { Kbd } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { IS_MAC } from "../constants/shortcuts-help.constants"
import { keyLabel } from "../helpers/key-label.helpers"
import type { ShortcutKeysProps } from "../types/shortcuts-help.types"

/** A binding as keycaps (⌘/Ctrl, ⇧, ⌥/Alt, the key, and any alternative keys). */
export function ShortcutKeys({ def }: Readonly<ShortcutKeysProps>) {
  const t = useT()

  return (
    <span className="flex items-center gap-1">
      {def.ctrlOrCmd && <Kbd>{IS_MAC ? "⌘" : "Ctrl"}</Kbd>}
      {def.shift && <Kbd>⇧</Kbd>}
      {def.alt && <Kbd>{IS_MAC ? "⌥" : "Alt"}</Kbd>}
      <Kbd>{keyLabel(def.key)}</Kbd>
      {def.altKeys?.map(k => (
        <span key={k} className="flex items-center gap-1">
          <span className="text-xs text-muted-foreground">{t("shortcuts.shortcuts-help-dialog.or")}</span>
          <Kbd>{keyLabel(k)}</Kbd>
        </span>
      ))}
    </span>
  )
}
