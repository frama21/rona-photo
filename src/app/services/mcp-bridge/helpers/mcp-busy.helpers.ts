import { isModalOpen, useAppStore } from "@/app/stores"
import { request } from "@/shared/events"
import { BLOCKING_MODALS } from "../constants"

/**
 * What the app is busy with, if anything: a dialog the user is working in, a Develop control being dragged, or a
 * running import, export or enhance.
 * @returns A short description, or null when idle.
 */
export function whatIsBusy(): string | null {
  const { ui, status } = useAppStore.getState()
  const modal = BLOCKING_MODALS.find(id => isModalOpen(ui, id))
  if (modal) return `the ${modal} dialog is open`
  if (request("adjusting", undefined)) return "the user is adjusting a photo"
  // A job the user started (import, export, enhance) is cancellable; the app's own refresh after a batch is not.
  const op = status.operations.find(o => o.state === "running" && o.cancellable)
  return op ? `${op.label}` : null
}

/**
 * Whether the app is busy.
 * @returns True when a change should wait.
 */
export const isBusy = (): boolean => whatIsBusy() !== null
