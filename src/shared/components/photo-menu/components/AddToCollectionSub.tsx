import { useAppStore } from "@/app/stores"
import { useT } from "@/shared/i18n"
import {
  ContextMenuItem,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger
} from "@/shared/components/ui"
import type { TargetIdsProps } from "../types/photo-menu-items.types"

/** "Add to collection" submenu. */
export function AddToCollectionSub({ targetIds }: Readonly<TargetIdsProps>) {
  const t = useT()

  const collections = useAppStore(s => s.catalog.collections)
  return (
    <ContextMenuSub>
      <ContextMenuSubTrigger>{t("metadata.photo-menu-items.add-to-collection")}</ContextMenuSubTrigger>
      <ContextMenuSubContent>
        {collections.length === 0 ? (
          <ContextMenuItem disabled>{t("metadata.photo-menu-items.no-collections")}</ContextMenuItem>
        ) : (
          collections.map(c => (
            <ContextMenuItem
              key={c.id}
              onSelect={() => useAppStore.getState().catalog.addToCollection(targetIds(), c.id)}
            >
              {c.name}
            </ContextMenuItem>
          ))
        )}
      </ContextMenuSubContent>
    </ContextMenuSub>
  )
}
