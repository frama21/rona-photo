import { useState } from "react"
import { Trash2 } from "lucide-react"
import { confirmDeleteFromDisk, rejectedImageIds } from "@/shared/services/catalog"
import { useAppStore } from "@/app/stores"
import { Button } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/**
 * PRD FR-META-003: "Option to permanently delete rejected files from disk."
 * Sits with the reject filter because that is where a cull ends — you flag the
 * misses, hide them, then get rid of them. Hidden when nothing is rejected so
 * the destructive action is never idly present.
 */
export function DeleteRejectedButton() {
  const t = useT()
  // Count, not ids: a fresh array from the selector would re-render this on
  // every unrelated catalog change. The ids are read once, on click.
  const count = useAppStore(s => s.catalog.images.filter(img => img.flag === "reject").length)
  const [busy, setBusy] = useState(false)
  if (count === 0) return null

  return (
    <Button
      variant="text"
      size="small"
      loading={busy}
      className="-ml-3 h-auto min-h-8 max-w-full self-start whitespace-normal py-1.5 text-left text-status-error hover:text-status-error"
      onClick={() => {
        setBusy(true)
        void confirmDeleteFromDisk(
          rejectedImageIds(),
          t("library.delete-rejected-button.subject", { count })
        ).finally(() => setBusy(false))
      }}
    >
      <Trash2 aria-hidden className="size-3!" />
      {t("library.delete-rejected-button.label", { count })}
    </Button>
  )
}
