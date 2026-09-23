/** Top navigation bar (UID §5.2): logo, mode switcher, search, status, actions. */
import { useEffect, useState } from "react"
import {
  ArrowLeft,
  Check,
  ChevronDown,
  CircleHelp,
  Download,
  FileDown,
  Info,
  Loader2,
  PanelLeft,
  PanelLeftClose,
  Redo2,
  Settings,
  SplitSquareHorizontal,
  TriangleAlert,
  Undo2
} from "lucide-react"
import { useAppStore } from "@shared/store"
import type { DbSaveStatus } from "@shared/store"
import { writeSidecar } from "@features/catalog"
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
  Tabs,
  TabsList,
  TabsTrigger,
  Toggle,
  toast
} from "@shared/ui"
import { cn } from "@shared/lib/cn"
import { useT, type MessageKey } from "@shared/i18n"

const SAVE_STATUS: Record<DbSaveStatus, { labelKey: MessageKey; dotClass: string } | null> = {
  idle: null,
  saving: { labelKey: "shell.save-status.saving", dotClass: "text-status-warning animate-pulse" },
  saved: { labelKey: "shell.save-status.saved", dotClass: "text-status-success" },
  error: { labelKey: "shell.save-status.failed", dotClass: "text-status-error" }
}

/** How long "Saved" stays spelled out on mobile before shrinking to just the check. */
const SAVED_TEXT_MS = 2000

function SaveStatusIndicator() {
  const t = useT()
  const status = useAppStore(s => s.status.dbSaveStatus)
  const runningOp = useAppStore(s => s.status.operations.find(op => op.state === "running"))
  const info = SAVE_STATUS[status]

  const [savedTextVisible, setSavedTextVisible] = useState(false)
  useEffect(() => {
    if (status !== "saved") return
    setSavedTextVisible(true)
    const timer = window.setTimeout(() => setSavedTextVisible(false), SAVED_TEXT_MS)
    return () => window.clearTimeout(timer)
  }, [status])

  return (
    <>
      {/* Desktop: a dot + label; running operations have their own place in the status bar. */}
      {info && (
        <span
          className="hidden items-center gap-1.5 text-xs text-muted-foreground md:flex"
          role="status"
          aria-label={t(info.labelKey)}
        >
          <span aria-hidden="true" className={cn("text-[8px] leading-none", info.dotClass)}>
            ●
          </span>
          <span>{t(info.labelKey)}</span>
        </span>
      )}
      {/* Mobile has no status bar: a running operation (export, import, AI) wins, then the save state. */}
      <span className="flex min-w-0 items-center text-xs md:hidden" role="status" aria-live="polite">
        {runningOp ? (
          <span key="op" className="animate-fade-in flex min-w-0 items-center gap-1.5 text-muted-foreground">
            <Loader2 className="size-3.5 shrink-0 animate-spin text-accent" aria-hidden="true" />
            <span className="max-w-32 truncate">{runningOp.label}</span>
            {runningOp.progress >= 0 && (
              <span className="shrink-0 tabular-nums text-foreground">{Math.round(runningOp.progress)}%</span>
            )}
          </span>
        ) : status === "saving" ? (
          <span key="saving" className="animate-fade-in flex items-center gap-1.5 text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
            {t("shell.save-status.saving")}
          </span>
        ) : status === "saved" ? (
          <span key="saved" className="animate-fade-in flex items-center gap-1 text-status-success">
            <Check className="size-3.5" aria-hidden="true" />
            <span
              className={cn(
                "overflow-hidden whitespace-nowrap transition-[max-width,opacity] duration-(--dur-slow) ease-out",
                savedTextVisible ? "max-w-20 opacity-100" : "max-w-0 opacity-0"
              )}
            >
              {t("shell.save-status.saved")}
            </span>
          </span>
        ) : status === "error" ? (
          <span key="error" className="animate-fade-in flex items-center gap-1 text-status-error">
            <TriangleAlert className="size-3.5" aria-hidden="true" />
            {t("shell.save-status.failed")}
          </span>
        ) : null}
      </span>
    </>
  )
}

/** Develop-only actions: undo, redo, before/after. */
function EditActions() {
  const t = useT()

  const editing = (s: ReturnType<typeof useAppStore.getState>) =>
    s.catalog.images.find(i => i.id === s.editor.editingImageId)
  const canUndo = useAppStore(s => (editing(s)?.historyIndex ?? -1) >= 0)
  const canRedo = useAppStore(s => {
    const img = editing(s)
    return !!img && img.historyIndex < img.history.length - 1
  })
  const beforeAfter = useAppStore(s => s.editor.beforeAfter)
  const { undo, redo, setBeforeAfter } = useAppStore.getState().editor
  return (
    <>
      <IconTooltip label={t("common.undo")}>
        <Button variant="ghost" size="icon" aria-label={t("common.undo")} disabled={!canUndo} onClick={undo}>
          <Undo2 />
        </Button>
      </IconTooltip>
      <IconTooltip label={t("common.redo")}>
        <Button variant="ghost" size="icon" aria-label={t("common.redo")} disabled={!canRedo} onClick={redo}>
          <Redo2 />
        </Button>
      </IconTooltip>
      {/* Mobile has no separate toggle: holding the canvas already previews the original (UID §8.2). */}
      <Toggle
        aria-label={t("shell.top-navbar.before-after")}
        title={t("shell.top-navbar.before-after-2")}
        pressed={beforeAfter}
        onPressedChange={setBeforeAfter}
        className="hidden size-8 p-0 md:inline-flex"
      >
        <SplitSquareHorizontal aria-hidden="true" />
      </Toggle>
    </>
  )
}

export function TopNavbar() {
  const t = useT()

  const view = useAppStore(s => s.ui.view)
  const setView = useAppStore(s => s.ui.setView)
  const sidebarOpen = useAppStore(s => s.ui.sidebarOpen)
  const toggleSidebar = useAppStore(s => s.ui.toggleSidebar)
  const projectName = useAppStore(s => s.catalog.projectName)
  const projectMode = useAppStore(s => s.catalog.projectMode)
  const activeImageId = useAppStore(s => s.catalog.activeImageId)
  const hasSelection = useAppStore(s => s.catalog.selectedImageIds.length > 0)
  const setImportDialogOpen = useAppStore(s => s.ui.setImportDialogOpen)
  const setExportDialogOpen = useAppStore(s => s.ui.setExportDialogOpen)
  const setSettingsOpen = useAppStore(s => s.ui.setSettingsOpen)
  const setShortcutsHelpOpen = useAppStore(s => s.ui.setShortcutsHelpOpen)
  const setDiagnosticsOpen = useAppStore(s => s.ui.setDiagnosticsOpen)
  const setMobilePhotoInfoOpen = useAppStore(s => s.ui.setMobilePhotoInfoOpen)

  const handleModeChange = (mode: string) => {
    if (mode === "develop") {
      if (!activeImageId) return
      useAppStore.getState().editor.openInEditor(activeImageId)
      setView("develop")
    } else if (mode === "library") {
      setView("library")
    }
  }

  const handleWriteSidecars = async () => {
    if (projectMode !== "directory") {
      toast({
        type: "error",
        title: t("shell.top-navbar.sidecars-unavailable"),
        description: t("shell.top-navbar.available-for-folder-bound")
      })
      return
    }
    const catalog = useAppStore.getState().catalog
    const ids =
      catalog.selectedImageIds.length > 0
        ? catalog.selectedImageIds
        : catalog.activeImageId
          ? [catalog.activeImageId]
          : []
    const records = catalog.images.filter(img => ids.includes(img.id))
    if (records.length === 0) {
      toast({ type: "info", title: t("shell.top-navbar.no-photos-selected") })
      return
    }
    let written = 0
    for (const record of records) {
      if (await writeSidecar(record)) written++
    }
    if (written > 0) {
      toast({
        type: "success",
        title: t("shell.top-navbar.sidecars-written", { count: written })
      })
    } else {
      toast({ type: "error", title: t("shell.top-navbar.no-sidecars-written") })
    }
  }

  // Persistence flushes a pending save itself when the open project changes (app/persistence).
  const closeProject = () => {
    useAppStore.getState().catalog.closeProject()
    setView("welcome")
  }

  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-panel-border bg-toolbar px-3">
      {/* Left: catalog drawer / sidebar toggle (Library) and the project menu (mark + name) */}
      <div className="flex min-w-0 flex-1 items-center gap-1">
        {/* Mobile Library has no hamburger — the catalog drawer is still reachable via edge-swipe (UID §8.4). */}
        {view !== "develop" && (
          <IconTooltip
            label={sidebarOpen ? t("shell.top-navbar.collapse-sidebar") : t("shell.top-navbar.expand-sidebar")}
          >
            <Button
              variant="ghost"
              size="icon"
              className="hidden md:inline-flex"
              aria-label={
                sidebarOpen ? t("shell.top-navbar.collapse-sidebar") : t("shell.top-navbar.expand-sidebar")
              }
              onClick={toggleSidebar}
            >
              {sidebarOpen ? <PanelLeftClose /> : <PanelLeft />}
            </Button>
          </IconTooltip>
        )}
        {view === "develop" && (
          <IconTooltip label={t("common.back")}>
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label={t("common.back")}
              onClick={() => setView("library")}
            >
              <ArrowLeft />
            </Button>
          </IconTooltip>
        )}
        <span className={view === "develop" ? "hidden md:inline-flex" : undefined}>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  className="min-w-0 gap-2 px-2"
                  aria-label={t("shell.top-navbar.project-menu")}
                >
                  <LumenMark size={22} className="hidden shrink-0 md:block" />
                  <LumenWordmark height={14} className="hidden shrink-0 md:block" />
                  {projectName && (
                    <span className="min-w-0 truncate text-xs font-normal text-muted-foreground">
                      {projectName}
                    </span>
                  )}
                  <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Button>
              }
            />
            <DropdownMenuContent align="start">
              <DropdownMenuItem onSelect={() => setImportDialogOpen(true)}>
                {t("shell.top-navbar.import-photos")}
              </DropdownMenuItem>
              <DropdownMenuItem disabled={projectMode !== "directory"} onSelect={() => void handleWriteSidecars()}>
                <FileDown className="mr-2 size-4" aria-hidden="true" />
                {t("shell.top-navbar.write-sidecars-json-xmp")}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={closeProject}>{t("shell.top-navbar.close-project")}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </span>
        <SaveStatusIndicator />
      </div>

      {/* Centre: Library | Develop — desktop only. Mobile Develop has a back
          button on the left instead, and mobile Library has no tab switcher at
          all (UID §8.2). */}
      <Tabs
        value={view === "develop" ? "develop" : "library"}
        onValueChange={handleModeChange}
        className="hidden md:block"
      >
        <TabsList aria-label={t("shell.top-navbar.application-mode")}>
          <TabsTrigger value="library" className="text-xs">
            {t("shell.top-navbar.library")}
          </TabsTrigger>
          <TabsTrigger value="develop" disabled={!activeImageId} className="text-xs">
            {t("common.develop")}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Right: undo, redo, before/after (Develop) · help, settings (never move, WCAG 3.2.6) · Export */}
      <div className="flex flex-1 items-center justify-end gap-1">
        {view === "develop" && <EditActions />}
        {view === "develop" && (
          <Button
            variant="ghost"
            size="icon"
            aria-label={t("common.info")}
            className="md:hidden"
            onClick={() => setMobilePhotoInfoOpen(true)}
          >
            <Info />
          </Button>
        )}
        <span className="hidden md:inline-flex">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button variant="ghost" size="icon" aria-label={t("common.help")}>
                  <CircleHelp />
                </Button>
              }
            />
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setShortcutsHelpOpen(true)}>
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
        </span>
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
        <Button
          size="sm"
          className="ml-1"
          onClick={() => setExportDialogOpen(true)}
          disabled={!hasSelection && !activeImageId}
        >
          <Download aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">{t("common.export")}</span>
        </Button>
      </div>
    </header>
  )
}
