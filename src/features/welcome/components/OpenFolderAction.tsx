import { FolderOpen } from "lucide-react"
import { supportsFileSystemAccess } from "@/core/storage/helpers/filesystem-api.helpers"
import { Button } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { openFolderProject } from "../services/welcome-actions.service"
import { useWelcomeStore } from "../stores/welcome.store"

/** "Open folder", the primary action: a folder-bound project; not shown where the browser has no File System Access API. */
export function OpenFolderAction() {
  const t = useT()
  const busy = useWelcomeStore(s => s.busy)
  if (!supportsFileSystemAccess()) return null
  return (
    <Button
      variant="flat"
      color="accent"
      size="large"
      data-preload="routes"
      onClick={() => void openFolderProject()}
      disabled={busy}
      prependIcon={<FolderOpen aria-hidden="true" />}
    >
      {t("welcome.welcome-page.open-folder")}
    </Button>
  )
}
