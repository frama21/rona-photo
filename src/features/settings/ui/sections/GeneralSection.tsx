import { useAppStore } from "@shared/store"
import { APP_NAME, APP_VERSION } from "@shared/config/constants"
import { Separator } from "@shared/ui"
import { Row } from "./parts"

export function GeneralSection() {
  const projectName = useAppStore(s => s.catalog.projectName)
  const projectMode = useAppStore(s => s.catalog.projectMode)
  const imageCount = useAppStore(s => s.catalog.images.length)
  const hasProject = useAppStore(s => s.catalog.projectId !== null)

  return (
    <div className="space-y-3">
      <Row label="Application" value={APP_NAME} />
      <Row label="Version" value={APP_VERSION} />
      <Separator />
      {hasProject ? (
        <>
          <Row label="Project" value={projectName} />
          <Row
            label="Storage mode"
            value={projectMode === "directory" ? "Folder-bound" : "Browser storage (OPFS)"}
          />
          <Row label="Photos" value={imageCount.toLocaleString()} />
        </>
      ) : (
        <p className="text-sm text-muted-foreground">No project open.</p>
      )}
    </div>
  )
}
