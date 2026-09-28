import { useAppStore } from "@/app/stores"
import { useT } from "@/shared/i18n"
import type { Rating } from "@/shared/entities/image-record"
import {
  ContextMenuItem,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger
} from "@/shared/components/ui"
import type { TargetIdsProps } from "../types/photo-menu-items.types"

/** Rating submenu: no rating to five stars. */
export function RatingSub({ targetIds }: Readonly<TargetIdsProps>) {
  const t = useT()
  return (
    <ContextMenuSub>
      <ContextMenuSubTrigger>{t("common.rating")}</ContextMenuSubTrigger>
      <ContextMenuSubContent>
        {([0, 1, 2, 3, 4, 5] as Rating[]).map(r => (
          <ContextMenuItem key={r} onSelect={() => useAppStore.getState().catalog.setRating(targetIds(), r)}>
            {r === 0 ? t("metadata.photo-menu-items.no-rating") : `${"★".repeat(r)}${"☆".repeat(5 - r)}`}
          </ContextMenuItem>
        ))}
      </ContextMenuSubContent>
    </ContextMenuSub>
  )
}
