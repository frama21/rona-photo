/** "Move up / down / to top / to bottom" for a list item, for people who cannot or would rather not drag (SRS-CTL-014). */
import { ContextMenuItem, ContextMenuSeparator } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import type { MoveDirection } from "../../helpers/reorder.helper"

const ITEMS: Array<{ direction: MoveDirection; key: "up" | "down" | "top" | "bottom" }> = [
  { direction: "up", key: "up" },
  { direction: "down", key: "down" },
  { direction: "top", key: "top" },
  { direction: "bottom", key: "bottom" }
]

export function MoveMenuItems({ onMove }: { onMove: (direction: MoveDirection) => void }) {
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
