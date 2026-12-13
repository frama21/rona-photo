import { useEffect, useState } from "react"
import { FolderOpen } from "lucide-react"
import { Button, RonaMark } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { getRecentProjects } from "@/shared/services/catalog/services/project-registry.service"

/**
 * Shown on the same URL after a refresh when a folder project's permission lapsed: the browser only grants access
 * again from a click, so the user resumes explicitly (or goes back to Welcome).
 */
export function ResumeProject({
  projectId,
  busy,
  onResume,
  onCancel
}: Readonly<{
  projectId: string
  busy: boolean
  onResume: () => void
  onCancel: () => void
}>) {
  const t = useT()
  const [name, setName] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    void getRecentProjects().then(list => {
      if (live) setName(list.find(p => p.id === projectId)?.name ?? null)
    })
    return () => {
      live = false
    }
  }, [projectId])

  return (
    <main
      id="main-content"
      className="flex h-full flex-col items-center justify-center gap-6 bg-canvas px-4 text-center"
    >
      <RonaMark size={48} />
      <div className="max-w-sm space-y-2">
        <h1 className="text-lg font-semibold text-foreground">{name ?? t("app.router.resume-title")}</h1>
        <p className="text-sm text-muted-foreground">{t("app.router.resume-body")}</p>
      </div>
      <div className="flex flex-col items-center gap-2">
        <Button variant="flat" color="accent" size="small" onClick={onResume} disabled={busy}>
          <FolderOpen aria-hidden="true" />
          {t("app.router.resume-button")}
        </Button>
        <Button variant="text" size="small" onClick={onCancel} disabled={busy}>
          {t("app.router.back-to-projects")}
        </Button>
      </div>
    </main>
  )
}
