import type { RetouchSpot } from "@/shared/entities/edit-settings"

export const HISTORY: Record<RetouchSpot["mode"], string> = {
  heal: "Heal spot",
  clone: "Clone spot",
  redeye: "Red eye removal"
}
