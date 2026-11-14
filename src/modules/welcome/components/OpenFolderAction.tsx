import { FolderOpen } from "lucide-react"
import { supportsFileSystemAccess } from "@/core/storage/helpers/filesystem-api.helper"
import { Button } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { openFolderProject } from "../services/welcome-actions.service"
import { useWelcomeStore } from "../stores/welcome.store"

/** "Open folder" — a folder-bound project; not shown at all where the browser has no File System Access API. */
export function OpenFolderAction() {
  const t = useT()
  const busy = useWelcomeStore(s => s.busy)
  if (!supportsFileSystemAccess()) return null
  return (
    <Button
      variant="outlined"
      size="regular"
      className="w-80"
      data-preload="routes"
      onClick={openFolderProject}
      disabled={busy}
    >
      <FolderOpen aria-hidden="true" /> {t("welcome.welcome-page.open-folder")}
    </Button>
  )
}
