import { useState } from "react"
import { FolderPlus } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { createOpfsProject } from "@/shared/services/catalog"
import { Button, toast } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { errorMessage } from "@/core/helpers/error-message.helpers"

/** Shown with no project open: creates a browser-storage project so files can be imported. */
export function NoProjectNotice() {
  const t = useT()
  const projectId = useAppStore(s => s.catalog.projectId)
  const [creatingProject, setCreatingProject] = useState(false)

  /** Creates a browser-storage project so files can be imported without one open. */
  const handleCreateProject = async () => {
    setCreatingProject(true)
    try {
      await createOpfsProject("My Photos")
      toast({ type: "success", title: t("import.import-dialog.project-my-photos-created") })
    } catch (err) {
      toast({
        type: "error",
        title: t("common.could-not-create"),
        description: errorMessage(err)
      })
    } finally {
      setCreatingProject(false)
    }
  }

  if (projectId) return null
  return (
    <div className="flex items-center justify-between gap-3 rounded-md border border-panel-border bg-surface-hover p-3">
      <p className="text-xs text-muted-foreground">{t("import.import-dialog.no-project-is-open")}</p>
      <Button variant="flat" color="accent" size="small" onClick={handleCreateProject} disabled={creatingProject}>
        <FolderPlus className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
        {t("import.import-dialog.create-project")}
      </Button>
    </div>
  )
}
