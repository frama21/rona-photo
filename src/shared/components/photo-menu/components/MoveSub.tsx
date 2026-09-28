import {
  ContextMenuItem,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger
} from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import type { MoveSubProps } from "../types/photo-menu-items.types"

/** "Order in collection" submenu (a manually ordered collection): reorder without dragging. */
export function MoveSub({ onMove }: Readonly<MoveSubProps>) {
  const t = useT()
  return (
    <ContextMenuSub>
      <ContextMenuSubTrigger>{t("library.reorder.in-collection")}</ContextMenuSubTrigger>
      <ContextMenuSubContent>
        {(["up", "down", "top", "bottom"] as const).map(direction => (
          <ContextMenuItem key={direction} onSelect={() => onMove(direction)}>
            {t(`library.reorder.${direction}`)}
          </ContextMenuItem>
        ))}
      </ContextMenuSubContent>
    </ContextMenuSub>
  )
}
