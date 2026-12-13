import type { GridChange } from "@/shared/types/grid-diff.types"

/**
 * Tells what a grid update did to the cells on screen, so only real changes animate and scrolling never does.
 * Scrolling mounts cells on positions nobody occupied before and unmounts ones that are still in the list, so those
 * are neither "entering" nor "leaving"; a sort moves ids between positions; a filter or a removal makes ids vanish
 * from the list and puts others where they were.
 * @param prev - The previous render's cells: id → position in the list.
 * @param next - This render's cells.
 * @param inList - Whether a photo is still in the (filtered, sorted) list at all.
 * @returns The moved, entering and leaving cells.
 */
export function classifyGridChange(
  prev: ReadonlyMap<string, number>,
  next: ReadonlyMap<string, number>,
  inList: (id: string) => boolean
): GridChange {
  const change: GridChange = { moved: [], entering: [], leaving: [] }
  const prevAt = new Map<number, string>()
  for (const [id, index] of prev) prevAt.set(index, id)
  for (const [id, to] of next) {
    const from = prev.get(id)
    if (from === undefined) {
      const was = prevAt.get(to)
      if (was !== undefined && was !== id) change.entering.push({ id, to })
    } else if (from !== to) change.moved.push({ id, from, to })
  }
  for (const [id, from] of prev) if (!next.has(id) && !inList(id)) change.leaving.push({ id, from })
  return change
}
