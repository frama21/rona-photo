/** "Move up / down / to top / to bottom" for a list item, for people who cannot or would rather not drag (SRS-CTL-014). */

import { ContextMenuItem, ContextMenuSeparator } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import type { MoveDirection } from "@/features/library/types/reorder.types"
import { ITEMS } from "./constants/move-menu-items.constants"

export function MoveMenuItems({
  onMove,
  isFirst,
  isLast
}: Readonly<{ onMove: (direction: MoveDirection) => void; isFirst?: boolean; isLast?: boolean }>) {
  const t = useT()
  return (
    <>
      {ITEMS.map(({ direction, key }) => (
        <ContextMenuItem
          key={direction}
          disabled={
            (isFirst && (direction === "up" || direction === "top")) ||
            (isLast && (direction === "down" || direction === "bottom"))
          }
          onSelect={() => onMove(direction)}
        >
          {t(`library.reorder.${key}`)}
        </ContextMenuItem>
      ))}
      <ContextMenuSeparator />
    </>
  )
}
