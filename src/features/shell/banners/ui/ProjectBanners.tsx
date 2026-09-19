/** Project-level states that must be explained, not hidden (UI/UX §5.4): read-only and save failure. */
import { useAppStore } from "@shared/store"
import { Banner } from "@shared/ui"

export function ProjectBanners(): React.JSX.Element | null {
  const readOnly = useAppStore(s => s.catalog.readOnly)
  const saveFailed = useAppStore(s => s.status.dbSaveStatus === "error")
  if (!readOnly && !saveFailed) return null
  return (
    <>
      {readOnly && (
        <Banner tone="warning" title="Read-only project.">
          This project was saved by a newer version of LUMEN, so it opens read-only and nothing you change will be
          saved. Update LUMEN to edit it.
        </Banner>
      )}
      {saveFailed && !readOnly && (
        <Banner tone="error" title="Changes could not be saved.">
          Your edits are still on screen. Keep this tab open and check that the project folder is reachable.
        </Banner>
      )}
    </>
  )
}
