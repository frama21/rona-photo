import { isModalOpen, useAppStore } from "@/app/stores"
import { BLOCKING_MODALS } from "../constants/mcp-client.constants"

/**
 * What the app is busy with, if anything: a dialog the user is working in, or a running import, export or enhance.
 * @returns A short description, or null when idle.
 */
export function whatIsBusy(): string | null {
  const { ui, status } = useAppStore.getState()
  const modal = BLOCKING_MODALS.find(id => isModalOpen(ui, id))
  if (modal) return `the ${modal} dialog is open`
  // A job the user started (import, export, enhance) is cancellable; the app's own refresh after a batch is not.
  const op = status.operations.find(o => o.state === "running" && o.cancellable)
  return op ? `${op.label}` : null
}

/**
 * Whether the app is busy.
 * @returns True when a change should wait.
 */
export const isBusy = (): boolean => whatIsBusy() !== null
