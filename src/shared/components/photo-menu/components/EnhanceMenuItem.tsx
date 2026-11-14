import { useAppStore } from "@/app/stores"
import { useT } from "@/shared/i18n"
import { ImageUpscale } from "lucide-react"
import { ContextMenuItem } from "@/shared/components/ui"
import type { EnhanceMenuItemProps } from "../types/photo-menu-items.types"

/**
 * Enhancement entry — enabled when the target set holds ≥1 RAW photo; the count
 * reflects RAW photos only (non-RAW are skipped by the dialog). Renders inside
 * the (lazily-mounted) context-menu content, so the one-pass RAW count runs only
 * while a menu is open.
 */
export function EnhanceMenuItem({ targetIds, onEnhance }: Readonly<EnhanceMenuItemProps>) {
  const t = useT()

  const rawCount = useAppStore(s => {
    const ids = new Set(targetIds())
    let n = 0
    for (const img of s.catalog.images) if (ids.has(img.id) && img.isRaw) n++
    return n
  })
  return (
    <ContextMenuItem disabled={rawCount === 0} onSelect={onEnhance}>
      <span className="flex w-full items-center gap-2">
        <ImageUpscale className="size-4" aria-hidden="true" />
        {rawCount > 1
          ? t("metadata.photo-menu-items.enhancement-count", { count: rawCount })
          : t("metadata.photo-menu-items.enhancement")}
        {rawCount === 0 ? (
          <span className="ml-auto text-xs text-muted-foreground">{t("metadata.photo-menu-items.raw-only")}</span>
        ) : null}
      </span>
    </ContextMenuItem>
  )
}
