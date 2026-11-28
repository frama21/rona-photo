/**
 * URL routing (ADR-0020, wouter): `/` → `/welcome`, `/p/:projectId/library`, `/p/:projectId/develop/:imageId`, and
 * anything else → `/welcome`. Which screen renders stays store-driven (`children`); the router adds the boot-time
 * restore gate for project URLs and keeps the address bar honest (route-sync.ts).
 */
import { useEffect, useState, type ReactNode } from "react"
import { Redirect, Route, Switch } from "wouter"
import { useAppStore } from "@/app/stores"
import { openProject } from "@/shared/services/catalog"
import { toast } from "@/shared/components/ui"
import { RouteLoader } from "@/shared/components/ui/route-loader"
import { useT } from "@/shared/i18n"
import { errorMessage } from "@/core/helpers/error-message.helper"
import { ROUTES } from "./constants/routes.constant"
import { parseLocation, paths, PATTERNS } from "./paths"
import { applyLocation, resumeRouteSync } from "./services/route-sync.service"
import { restoreProject } from "./helpers/guards.helper"
import type { RestoreResult } from "./types/guards.types"
import { ResumeProject } from "./screens/resume-project"

// One restore per page load (for the boot URL's project), shared by StrictMode's double-mounted effects.
let bootRestore: { projectId: string; result: Promise<RestoreResult> } | null = null

/**
 * Shows the project URL's screen once that project is open: restores it at boot, or asks to resume a folder project.
 */
function ProjectGate({ children }: Readonly<{ children: ReactNode }>) {
  const t = useT()
  const loc = parseLocation(window.location.pathname, window.location.search)
  const projectId = loc && loc.kind !== "welcome" ? loc.projectId : null
  const loaded = useAppStore(s => s.catalog.projectId !== null && s.catalog.projectId === projectId)
  const [phase, setPhase] = useState<"restoring" | "needs-permission" | "done">(loaded ? "done" : "restoring")
  const [busy, setBusy] = useState(false)

  /**
   * Lands on the URL's screen (photo, compare) once the project is open, then lets the URL follow the store again.
   * @param ok - Whether the project opened.
   */
  const finish = (ok: boolean) => {
    const target = parseLocation(window.location.pathname, window.location.search)
    if (ok && target) applyLocation(useAppStore.getState(), target)
    if (!ok) toast({ type: "error", title: t("welcome.welcome-page.project-could-not-be") })
    setPhase("done")
    resumeRouteSync()
  }

  useEffect(() => {
    if (!projectId || loaded) return
    // Only the boot URL is restored; reaching another project's URL later behaves as before (Welcome).
    if (bootRestore && bootRestore.projectId !== projectId) {
      setPhase("done")
      resumeRouteSync()
      return
    }
    let live = true
    bootRestore ??= { projectId, result: restoreProject(projectId) }
    void bootRestore.result
      .then(result => {
        if (!live) return
        if (result === "needs-permission") setPhase("needs-permission")
        else finish(result === "ok")
      })
      .catch(() => live && finish(false))
    return () => {
      live = false
    }
    // Boot-time only: the gate never re-restores after the first result.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!projectId) return <Redirect to={paths.welcome()} replace />
  if (loaded || phase === "done") return <>{children}</>
  if (phase === "needs-permission") {
    return (
      <ResumeProject
        projectId={projectId}
        busy={busy}
        onResume={async () => {
          setBusy(true)
          try {
            // A click: openProject may now requestPermission() (same path as opening a recent project on Welcome).
            finish(await openProject(projectId))
          } catch (err) {
            toast({
              type: "error",
              title: t("welcome.welcome-page.failed-to-open-project"),
              description: errorMessage(err)
            })
            finish(false)
          } finally {
            setBusy(false)
          }
        }}
        onCancel={() => {
          setPhase("done")
          resumeRouteSync()
        }}
      />
    )
  }
  return <RouteLoader label={t("app.app.opening-workspace")} />
}

/**
 * The route switch around the store-driven screen.
 * @param props - `children`: the current screen.
 */
export function AppRouter({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <Switch>
      {/* Routes outside a project (Welcome) come straight from the modules' routes.ts; project routes share the gate. */}
      {ROUTES.filter(r => !r.path.startsWith("/p/")).map(r => (
        <Route key={r.path} path={r.path}>
          {children}
        </Route>
      ))}
      <Route path={PATTERNS.project}>
        <ProjectGate>{children}</ProjectGate>
      </Route>
      <Route>
        <Redirect to={paths.welcome()} replace />
      </Route>
    </Switch>
  )
}
