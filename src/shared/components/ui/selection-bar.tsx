import { useEffect, type ReactNode } from "react"
import { X } from "lucide-react"
import { useT } from "@/shared/i18n"
import { Button } from "./button"

/**
 * The action bar for the items selected in a grid (design guide, SelectionBar): a pill floating at the bottom centre of
 * the area it is placed in (which must be `relative`), "N selected", up to three actions (the first `tonal` accent, the
 * others `outlined`, all small) and a cancel button; Escape cancels too.
 */
export function SelectionBar({
  count,
  onCancel,
  children
}: Readonly<{ count: number; onCancel: () => void; children?: ReactNode }>) {
  const t = useT()
  useEffect(() => {
    /**
     * Escape clears the selection unless something already used the key (a dialog, a text field).
     * @param e - The key event.
     */
    const onKey = (e: KeyboardEvent) => {
      const target = e.target
      const typing = target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)
      if (e.key === "Escape" && !e.defaultPrevented && !typing && !document.querySelector('[data-modal="true"]'))
        onCancel()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [onCancel])
  return (
    <div
      role="toolbar"
      aria-label={t("common.selection-actions")}
      className="animate-pill-in absolute inset-x-0 bottom-4 z-(--z-panel) mx-auto flex w-fit max-w-[640px] items-center gap-2 rounded-lg border border-border bg-surface-2 py-2 pr-2 pl-4 shadow-e1"
    >
      <span className="mr-2 text-sm font-medium tabular-nums">
        {t("shell.status-bar.selected-count", { count })}
      </span>
      {children}
      <Button
        variant="text"
        size="small"
        label={t("common.clear-selection")}
        onClick={onCancel}
        icon={<X aria-hidden="true" />}
      />
    </div>
  )
}
