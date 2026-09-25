import type { MoveDirection } from "../../../types/reorder.types"

export const ITEMS: Array<{ direction: MoveDirection; key: "up" | "down" | "top" | "bottom" }> = [
  { direction: "up", key: "up" },
  { direction: "down", key: "down" },
  { direction: "top", key: "top" },
  { direction: "bottom", key: "bottom" }
]
