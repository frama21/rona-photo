import type { ProjectState } from "../types"

/**
 * True when a persisted part of the *same* project changed (opening/closing a project is not an edit).
 * @param now - The project after the change.
 * @param prev - The project before the change.
 * @returns Whether the change needs saving.
 */
export function persistedProjectChanged(now: ProjectState, prev: ProjectState): boolean {
  if (!now.projectId || now.projectId !== prev.projectId) return false
  return (
    now.images !== prev.images ||
    now.collections !== prev.collections ||
    now.smartCollections !== prev.smartCollections ||
    now.presets !== prev.presets ||
    now.exportPresets !== prev.exportPresets ||
    now.keywordSets !== prev.keywordSets ||
    now.luts !== prev.luts ||
    now.thumbSigs !== prev.thumbSigs ||
    now.projectSettings !== prev.projectSettings ||
    now.projectName !== prev.projectName
  )
}
