/** Welcome / onboarding screen (UID §14.1). */
import { lazy, Suspense, useCallback, useEffect, useState } from "react"
import { CircleHelp, FolderOpen, ImagePlus, Info, Loader2, MoreVertical, Settings, Trash2 } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { ShortcutsHelpDialog } from "@/features/shortcuts"
import { DiagnosticsDialog } from "@/features/diagnostics"
import {
  createOpfsProject,
  createProjectFromDirectory,
  deleteProjectById,
  getRecentProjects,
  importFiles,
  openProject
} from "@/app/stores/catalog/services"
import { scanDirectory, supportsFileSystemAccess } from "@/core/storage/filesystem-api"
import { APP_VERSION } from "@/app/config/app.config"
import type { RecentProject } from "@/shared/entities/project-db"
import {
  LumenMark,
  LumenWordmark,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  IconTooltip,
  Input,
  Progress,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  toast
} from "@/shared/components/ui"
import { useLocale, useT } from "@/shared/i18n"
import { formatRelative } from "@/shared/lib/format-intl"
import { errorMessage } from "@/core/lib/error-message"

// Settings is not needed for first paint: it loads (with the primitives only it uses) when first opened.
const SettingsDialog = lazy(() => import("@/features/settings").then(m => ({ default: m.SettingsDialog })))

function ImportProgress() {
  const operations = useAppStore(s => s.status.operations)
  const running = operations.find(op => op.state === "running")
  if (!running) return null
  return (
    <div className="flex w-80 items-center gap-2 text-xs text-muted-foreground">
      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
      <span className="truncate">{running.label}</span>
      {running.progress >= 0 && (
        <Progress value={running.progress} className="w-24 shrink-0" aria-label={running.label} />
      )}
    </div>
  )
}

export function WelcomePage() {
  const t = useT()
  const locale = useLocale()

  const setSettingsOpen = useAppStore(s => s.ui.setSettingsOpen)
  const setShortcutsHelpOpen = useAppStore(s => s.ui.setShortcutsHelpOpen)
  const setDiagnosticsOpen = useAppStore(s => s.ui.setDiagnosticsOpen)
  const settingsOpen = useAppStore(s => s.ui.settingsOpen)
  const setImportDialogOpen = useAppStore(s => s.ui.setImportDialogOpen)

  const [recents, setRecents] = useState<RecentProject[]>([])
  const [busy, setBusy] = useState(false)
  const [namePromptOpen, setNamePromptOpen] = useState(false)
  const [projectName, setProjectName] = useState("My Photos")
  const fsSupported = supportsFileSystemAccess()

  const refreshRecents = useCallback(() => {
    getRecentProjects()
      .then(setRecents)
      .catch(() => setRecents([]))
  }, [])

  useEffect(() => {
    refreshRecents()
  }, [refreshRecents])

  /** Creates a project bound to a picked folder and imports its photos. */
  const handleOpenFolder = async () => {
    if (busy) return
    setBusy(true)
    try {
      const result = await createProjectFromDirectory()
      if (!result) return // cancelled
      const files = await scanDirectory(result.handle, true)
      if (files.length === 0) {
        toast({ type: "info", title: t("welcome.welcome-page.no-photos-found-in") })
        return
      }
      const summary = await importFiles(files)
      toast({
        type: "success",
        title: t("welcome.welcome-page.imported-photos", { count: summary.imported }),
        description:
          summary.errors.length > 0
            ? t("welcome.welcome-page.files-failed", { count: summary.errors.length })
            : undefined
      })
    } catch (err) {
      toast({
        type: "error",
        title: t("welcome.welcome-page.could-not-open-project"),
        description: errorMessage(err)
      })
    } finally {
      setBusy(false)
    }
  }

  /** Creates a browser-storage project and opens the import dialog. */
  const handleCreateOpfsProject = async () => {
    if (busy) return
    setBusy(true)
    try {
      await createOpfsProject(projectName.trim() || "My Photos")
      setImportDialogOpen(true)
    } catch (err) {
      toast({
        type: "error",
        title: t("common.could-not-create"),
        description: errorMessage(err)
      })
    } finally {
      setBusy(false)
    }
  }

  /**
   * Opens a recent project.
   * @param id - The project id.
   */
  const handleOpenRecent = async (id: string) => {
    if (busy) return
    setBusy(true)
    try {
      const ok = await openProject(id)
      if (!ok) {
        toast({ type: "error", title: t("welcome.welcome-page.project-could-not-be") })
        refreshRecents()
      }
    } catch (err) {
      toast({
        type: "error",
        title: t("welcome.welcome-page.failed-to-open-project"),
        description: errorMessage(err)
      })
    } finally {
      setBusy(false)
    }
  }

  /**
   * Deletes a recent project after a confirmation.
   * @param project - The project.
   */
  const handleDeleteRecent = async (project: RecentProject) => {
    if (!window.confirm(t("welcome.welcome-page.confirm-delete", { name: project.name }))) return
    try {
      await deleteProjectById(project.id)
      toast({ type: "success", title: t("welcome.welcome-page.deleted-project", { name: project.name }) })
    } catch (err) {
      toast({
        type: "error",
        title: t("welcome.welcome-page.failed-to-delete-project"),
        description: errorMessage(err)
      })
    }
    refreshRecents()
  }

  const openFolderButton = (
    <Button
      variant="outline"
      className="h-11 w-80 md:h-9"
      onClick={handleOpenFolder}
      disabled={busy || !fsSupported}
    >
      <FolderOpen aria-hidden="true" /> {t("welcome.welcome-page.open-folder")}
    </Button>
  )

  return (
    <TooltipProvider>
      {/* id matches SkipLink's target, as Library and Develop do — without it
          the skip link has nowhere to go on the first screen a user lands on. */}
      <main
        id="main-content"
        aria-label={t("welcome.welcome-page.welcome")}
        className="relative flex min-h-full flex-col items-center justify-center gap-8 bg-canvas px-4 pt-[calc(2.5rem+env(safe-area-inset-top))] pb-[calc(2.5rem+env(safe-area-inset-bottom))]"
      >
        {/* Help and Settings sit top-right on every screen (WCAG 3.2.6). */}
        {/* Title-bar drag strip for the installed desktop app (Window Controls Overlay); zero height otherwise. */}
        <div
          aria-hidden="true"
          className="titlebar-drag absolute inset-x-0 top-0 h-[env(titlebar-area-height,0px)]"
        />
        <div className="titlebar-right absolute top-[calc(0.5rem+env(safe-area-inset-top))] flex items-center gap-1">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="ghost" size="icon" aria-label={t("common.help")}>
                  <CircleHelp />
                </Button>
              }
            />
            <DropdownMenuContent align="end">
              {/* Keyboard shortcuts mean nothing on a phone or touch tablet: desktop only. */}
              <DropdownMenuItem className="hidden md:flex" onSelect={() => setShortcutsHelpOpen(true)}>
                {t("common.keyboard-shortcuts")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDiagnosticsOpen(true)}>
                {t("common.copy-diagnostics")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setSettingsOpen(true, "about")}>
                {t("welcome.welcome-page.about")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <IconTooltip label={t("common.settings")}>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("common.settings")}
              onClick={() => setSettingsOpen(true)}
            >
              <Settings />
            </Button>
          </IconTooltip>
        </div>
        <div className="flex flex-col items-center gap-4 text-center">
          <LumenMark size={64} className="animate-iris" />
          <h1 className="animate-rise [animation-delay:80ms]">
            <span className="sr-only">{t("welcome.welcome-page.lumen")}</span>
            <LumenWordmark height={28} decorative />
          </h1>
          <p className="animate-rise max-w-md text-sm text-muted-foreground [animation-delay:160ms]">
            {t("welcome.welcome-page.professional-photo-editing-in")}
          </p>
        </div>

        <div className="flex flex-col items-center gap-3 [animation-delay:240ms] animate-rise">
          {namePromptOpen ? (
            <form
              className="flex w-80 items-center gap-2"
              onSubmit={e => {
                e.preventDefault()
                void handleCreateOpfsProject()
              }}
            >
              <Input
                id="new-project-name"
                name="new-project-name"
                ref={el => el?.focus()}
                value={projectName}
                onChange={e => setProjectName(e.target.value)}
                aria-label={t("welcome.welcome-page.project-name")}
                placeholder={t("welcome.welcome-page.project-name")}
                className="h-9 flex-1"
              />
              <Button type="submit" size="sm" disabled={busy}>
                {t("common.create")}
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setNamePromptOpen(false)}>
                {t("common.cancel")}
              </Button>
            </form>
          ) : (
            <Button className="h-11 w-80 md:h-9" onClick={() => setNamePromptOpen(true)} disabled={busy}>
              <ImagePlus aria-hidden="true" /> {t("welcome.welcome-page.new-project")}
            </Button>
          )}

          {fsSupported ? (
            openFolderButton
          ) : (
            <Tooltip>
              <TooltipTrigger render={<span className="inline-block rounded-md">{openFolderButton}</span>} />
              <TooltipContent>{t("welcome.welcome-page.folder-bound-projects-need")}</TooltipContent>
            </Tooltip>
          )}

          <p className="text-xs text-muted-foreground">{t("welcome.welcome-page.your-photos-never-leave")}</p>

          <ImportProgress />
          {busy && (
            <div className="flex w-80 items-center gap-2 text-xs text-muted-foreground" role="status">
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              <span>{t("welcome.welcome-page.opening-project")}</span>
            </div>
          )}
        </div>

        {recents.length > 0 && (
          <section aria-label={t("welcome.welcome-page.recent-projects")} className="w-full max-w-md">
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t("welcome.welcome-page.recent-projects-2")}
            </h2>
            <ul className="space-y-1.5">
              {recents.map(project => (
                <li
                  key={project.id}
                  className="flex items-center gap-2 rounded-lg border border-panel-border bg-panel px-3 py-2 transition-colors hover:bg-surface-hover"
                >
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-center gap-3 text-left pointer-coarse:min-h-11"
                    onClick={() => void handleOpenRecent(project.id)}
                    disabled={busy}
                  >
                    <FolderOpen className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-foreground">{project.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {t("common.photo-count", { count: project.imageCount })} ·{" "}
                        {formatRelative(project.lastOpenedAt, locale)}
                      </span>
                    </span>
                  </button>
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={t("welcome.welcome-page.project-actions", { name: project.name })}
                          className="shrink-0"
                        >
                          <MoreVertical />
                        </Button>
                      }
                    />
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => void handleDeleteRecent(project)}>
                        <Trash2 className="mr-2 size-4" aria-hidden="true" />{" "}
                        {t("welcome.welcome-page.delete-project")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* UID §14.1: "Footer: Links to help, settings, about" */}
        <footer className="flex items-center gap-2 text-xs text-muted-foreground">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSettingsOpen(true, "about")}
            className="gap-1.5 text-xs text-muted-foreground"
          >
            <Info aria-hidden="true" /> {t("welcome.welcome-page.about")}
          </Button>
          <span>v{APP_VERSION}</span>
        </footer>

        <Suspense fallback={null}>{settingsOpen && <SettingsDialog />}</Suspense>
        <ShortcutsHelpDialog />
        <DiagnosticsDialog />
      </main>
    </TooltipProvider>
  )
}
