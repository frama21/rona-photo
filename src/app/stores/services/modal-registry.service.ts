import type { ModalId } from "../types/stores.types"

// The modal ids whose feature folder is in this build, filled by `app/modals` at load (features may read it, not the
// glob that finds them: a feature cannot import `app/modals`).
const registered = new Set<ModalId>()

/**
 * Records the modals that a feature registers (called once by `app/modals` when its registry loads).
 * @param ids - The discovered modal ids.
 */
export function registerModals(ids: Iterable<ModalId>): void {
  for (const id of ids) registered.add(id)
}

/**
 * Whether a modal's feature is present in this build, so menus can hide entries whose feature folder was removed.
 * @param id - The modal.
 * @returns True when a feature registers it.
 */
export function hasModal(id: ModalId): boolean {
  return registered.has(id)
}
