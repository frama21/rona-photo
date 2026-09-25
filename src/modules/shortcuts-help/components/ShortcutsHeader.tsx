import { DialogDescription, DialogHeader, DialogTitle } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/** The shortcut dialog's title and description. */
export function ShortcutsHeader() {
  const t = useT()
  return (
    <DialogHeader>
      <DialogTitle>{t("shortcuts.shortcuts-help-dialog.keyboard-shortcuts")}</DialogTitle>
      <DialogDescription>{t("shortcuts.shortcuts-help-dialog.click-a-shortcut-to")}</DialogDescription>
    </DialogHeader>
  )
}
