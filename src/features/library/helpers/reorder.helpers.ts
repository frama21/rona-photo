import type { MoveDirection } from "@/features/library/types/reorder.types"
/**
 * Moves `dragId` to `targetId`'s slot and returns the new id order (unchanged when either is missing or equal).
 * @param ids - The current order.
 * @param dragId - The dragged id.
 * @param targetId - The id it was dropped on.
 * @returns The new order.
 */
export function reorderedIds(ids: string[], dragId: string, targetId: string): string[] {
  const from = ids.indexOf(dragId)
  const to = ids.indexOf(targetId)
  if (from < 0 || to < 0 || from === to) return ids
  const next = [...ids]
  next.splice(from, 1)
  next.splice(to, 0, dragId)
  return next
}

/**
 * Moves one id a step or to an end, without dragging (SRS-CTL-014). Returns the new order and the new 1-based position;
 * `changed` is false when the id is missing or already at that end.
 * @param ids - The current order.
 * @param id - The id to move.
 * @param direction - Up, down, top or bottom.
 * @returns The new order, the new position and whether anything changed.
 */
export function moveIds(
  ids: string[],
  id: string,
  direction: MoveDirection
): { ids: string[]; position: number; changed: boolean } {
  const from = ids.indexOf(id)
  if (from < 0) return { ids, position: 0, changed: false }
  const targets: Record<MoveDirection, number> = { up: from - 1, down: from + 1, top: 0, bottom: ids.length - 1 }
  const to = targets[direction]
  if (to < 0 || to >= ids.length || to === from) return { ids, position: from + 1, changed: false }
  const next = [...ids]
  next.splice(from, 1)
  next.splice(to, 0, id)
  return { ids: next, position: to + 1, changed: true }
}

/**
 * Alt+↑ / Alt+↓ (Alt+Shift for the ends) → a direction, or null.
 * @param e - The key event's key and modifiers.
 * @returns The direction, or null.
 */
export function moveDirectionForKey(e: { key: string; altKey: boolean; shiftKey: boolean }): MoveDirection | null {
  if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return null
  if (e.key === "ArrowUp") return e.shiftKey ? "top" : "up"
  return e.shiftKey ? "bottom" : "down"
}
