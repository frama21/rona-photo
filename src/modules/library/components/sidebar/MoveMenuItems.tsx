/** "Move up / down / to top / to bottom" for a list item, for people who cannot or would rather not drag (SRS-CTL-014). */

import { ContextMenuItem, ContextMenuSeparator } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import type { MoveDirection } from "@/modules/library/types/reorder.types"
import { ITEMS } from "./constants/move-menu-items.constant"

export function MoveMenuItems({ onMove }: Readonly<{ onMove: (direction: MoveDirection) => void }>) {
  const t = useT()
  return (
    <>
      {ITEMS.map(({ direction, key }) => (
        <ContextMenuItem key={direction} onSelect={() => onMove(direction)}>
          {t(`library.reorder.${key}`)}
        </ContextMenuItem>
      ))}
      <ContextMenuSeparator />
    </>
  )
}
