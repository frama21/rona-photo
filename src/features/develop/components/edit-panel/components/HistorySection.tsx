import { HistoryPanel } from "@/features/develop/components/history"
import type { CompactProps } from "../types/panel-registry.types"

/** History: on mobile without its own header, with the Snapshots list below it (the only place a phone can restore one). */
export function HistorySection({ compact }: CompactProps) {
  return compact ? <HistoryPanel headless /> : <HistoryPanel />
}
