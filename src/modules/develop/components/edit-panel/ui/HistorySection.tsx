import { HistoryPanel } from "@/modules/develop/components/history"
import type { CompactProps } from "../types/panel-registry.types"

/** History: on mobile without snapshots and without its own header. */
export function HistorySection({ compact }: CompactProps) {
  return compact ? <HistoryPanel showSnapshots={false} headless /> : <HistoryPanel />
}
