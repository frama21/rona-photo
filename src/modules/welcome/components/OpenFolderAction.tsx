import { FolderOpen } from "lucide-react"
import { supportsFileSystemAccess } from "@/core/storage/helpers/filesystem-api.helper"
import { Button, Tooltip, TooltipContent, TooltipTrigger } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { openFolderProject } from "../services/welcome-actions.service"
import { useWelcomeStore } from "../stores/welcome.store"

/** "Open folder" — a folder-bound project; disabled, with the reason as a tooltip, without the File System API. */
export function OpenFolderAction() {
  const t = useT()
  const busy = useWelcomeStore(s => s.busy)
  const fsSupported = supportsFileSystemAccess()
  const openFolderButton = (
    <Button
      variant="outline"
      className="h-11 w-80 md:h-9"
      onClick={openFolderProject}
      disabled={busy || !fsSupported}
    >
      <FolderOpen aria-hidden="true" /> {t("welcome.welcome-page.open-folder")}
    </Button>
  )
  if (fsSupported) return openFolderButton
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="inline-block rounded-md">{openFolderButton}</span>} />
      <TooltipContent>{t("welcome.welcome-page.folder-bound-projects-need")}</TooltipContent>
    </Tooltip>
  )
}
