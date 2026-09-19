/** Top navigation bar (UID §5.2): logo, mode switcher, search, status, actions. */
import { useEffect, useMemo, useState } from "react"
import { Download, FileDown, Menu, Moon, MoreVertical, PanelLeft, PanelLeftClose, Search, Sun } from "lucide-react"
import { useAppStore } from "@shared/store"
import type { DbSaveStatus, Theme } from "@shared/store"
import { writeSidecar } from "@features/catalog"
import {
  ApertureMark,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  IconTooltip,
  Input,
  Tabs,
  TabsList,
  TabsTrigger,
  toast
} from "@shared/ui"
import { formatAperture, formatFocalLength, formatShutter } from "@shared/lib/format"
import { debounce } from "@engine/util"
import { cn } from "@shared/lib/cn"
import { PhotoInfoButton } from "./PhotoInfoButton"

/**
 * Light-meter readout (Design.md §3, signature): the active photo's exposure in
 * instrument mono, like a meter's LCD. Context-aware — only appears when a photo
 * is active and it carries EXIF, and only where there's room (≥lg).
 */
function LightMeterReadout() {
  const view = useAppStore(s => s.ui.view)
  const exif = useAppStore(s => {
    const id = s.editor.editingImageId ?? s.catalog.activeImageId
    return s.catalog.images.find(i => i.id === id)?.exif ?? null
  })
  // In Develop the exposure shows under the histogram — don't repeat it here.
  if (view === "develop") return null
  if (!exif || (exif.aperture == null && exif.shutter == null && exif.iso == null)) return null
  const parts = [
    formatAperture(exif.aperture),
    formatShutter(exif.shutter),
    exif.iso != null ? `ISO ${exif.iso}` : null,
    formatFocalLength(exif.focalLength)
  ].filter((p): p is string => p != null && p !== "—")
  if (parts.length === 0) return null
  return (
    <span
      className="hidden items-center gap-2 border-l border-panel-border pl-3 font-mono text-[11px] tracking-tight text-muted-foreground lg:flex"
      aria-label="Exposure of the active photo"
    >
      {parts.map((p, i) => (
        <span key={i} className={i === 0 ? "text-foreground/80" : undefined}>
          {p}
        </span>
      ))}
    </span>
  )
}

const SAVE_STATUS: Record<DbSaveStatus, { label: string; dotClass: string } | null> = {
  idle: null,
  saving: { label: "Saving…", dotClass: "text-status-warning animate-pulse" },
  saved: { label: "Saved", dotClass: "text-status-success" },
  error: { label: "Save failed", dotClass: "text-status-error" }
}

function SaveStatusIndicator() {
  const status = useAppStore(s => s.status.dbSaveStatus)
  const info = SAVE_STATUS[status]
  if (!info) return null
  return (
    <span
      className="flex items-center gap-1.5 text-xs text-muted-foreground"
      role="status"
      aria-label={info.label}
    >
      <span aria-hidden="true" className={cn("text-[8px] leading-none", info.dotClass)}>
        ●
      </span>
      <span className="hidden md:inline">{info.label}</span>
    </span>
  )
}

function ThemeToggle() {
  const theme = useAppStore(s => s.ui.theme)
  const setTheme = useAppStore(s => s.ui.setTheme)
  const next: Theme = theme === "dark" ? "light" : "dark"

  return (
    <IconTooltip label={`Switch to ${next} theme`}>
      <Button variant="ghost" size="icon" aria-label={`Switch to ${next} theme`} onClick={() => setTheme(next)}>
        {theme === "dark" ? <Moon /> : <Sun />}
      </Button>
    </IconTooltip>
  )
}

function SearchField() {
  const setFilter = useAppStore(s => s.catalog.setFilter)
  const storeSearch = useAppStore(s => s.catalog.filter.search)
  const [value, setValue] = useState(storeSearch)

  const debouncedSetFilter = useMemo(() => debounce((search: string) => setFilter({ search }), 300), [setFilter])
  useEffect(() => () => debouncedSetFilter.cancel(), [debouncedSetFilter])

  return (
    <div className="relative hidden lg:block">
      <Search
        className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        id="navbar-search"
        name="navbar-search"
        type="search"
        value={value}
        onChange={e => {
          setValue(e.target.value)
          debouncedSetFilter(e.target.value)
        }}
        placeholder="Search photos…"
        aria-label="Search photos"
        className="h-8 w-48 pl-7 text-xs"
      />
    </div>
  )
}

export function TopNavbar() {
  const view = useAppStore(s => s.ui.view)
  const setView = useAppStore(s => s.ui.setView)
  const sidebarOpen = useAppStore(s => s.ui.sidebarOpen)
  const toggleSidebar = useAppStore(s => s.ui.toggleSidebar)
  const mobileSidebarOpen = useAppStore(s => s.ui.mobileSidebarOpen)
  const setMobileSidebarOpen = useAppStore(s => s.ui.setMobileSidebarOpen)
  const projectName = useAppStore(s => s.catalog.projectName)
  const projectMode = useAppStore(s => s.catalog.projectMode)
  const activeImageId = useAppStore(s => s.catalog.activeImageId)
  const hasSelection = useAppStore(s => s.catalog.selectedImageIds.length > 0)
  const setImportDialogOpen = useAppStore(s => s.ui.setImportDialogOpen)
  const setExportDialogOpen = useAppStore(s => s.ui.setExportDialogOpen)
  const setSettingsOpen = useAppStore(s => s.ui.setSettingsOpen)
  const setShortcutsHelpOpen = useAppStore(s => s.ui.setShortcutsHelpOpen)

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
        title: "Sidecars unavailable",
        description: "Available for folder-bound projects"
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
      toast({ type: "info", title: "No photos selected" })
      return
    }
    let written = 0
    for (const record of records) {
      if (await writeSidecar(record)) written++
    }
    if (written > 0) {
      toast({
        type: "success",
        title: `Sidecars written for ${written} photo${written === 1 ? "" : "s"}`
      })
    } else {
      toast({ type: "error", title: "No sidecars written" })
    }
  }

  // Persistence flushes a pending save itself when the open project changes (app/persistence).
  const closeProject = () => {
    useAppStore.getState().catalog.closeProject()
    setView("welcome")
  }

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-panel-border bg-toolbar px-3">
      {/* Left: menu (mobile drawer) / collapse (desktop), logo, wordmark, project */}
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {/* Mobile: open the catalog drawer. Hidden in Develop, which has no
            catalog sidebar (it uses the tool rail instead). */}
        {view !== "develop" && (
          <IconTooltip label="Open catalog">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label="Open catalog"
              onClick={() => setMobileSidebarOpen(!mobileSidebarOpen)}
            >
              <Menu />
            </Button>
          </IconTooltip>
        )}
        {/* Desktop (Library only): collapse/expand the catalog sidebar. */}
        {view !== "develop" && (
          <IconTooltip label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}>
            <Button
              variant="ghost"
              size="icon"
              className="hidden md:inline-flex"
              aria-label={sidebarOpen ? "Collapse sidebar" : "Expand sidebar"}
              onClick={toggleSidebar}
            >
              {sidebarOpen ? <PanelLeftClose /> : <PanelLeft />}
            </Button>
          </IconTooltip>
        )}
        <ApertureMark size={22} />
        <span className="hidden font-display text-[15px] font-semibold tracking-[0.16em] text-foreground md:inline">
          LUMEN
        </span>
        {projectName && <span className="min-w-0 truncate text-xs text-muted-foreground">{projectName}</span>}
        <LightMeterReadout />
      </div>

      {/* Center: mode switcher */}
      <Tabs value={view === "develop" ? "develop" : "library"} onValueChange={handleModeChange}>
        <TabsList aria-label="Application mode">
          <TabsTrigger value="library" className="text-xs">
            Library
          </TabsTrigger>
          <TabsTrigger value="develop" disabled={!activeImageId} className="text-xs">
            Develop
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Right: search, save status, theme, export, overflow */}
      <div className="flex flex-1 items-center justify-end gap-1.5">
        <SearchField />
        <SaveStatusIndicator />
        {view === "develop" && <PhotoInfoButton />}
        <ThemeToggle />
        <Button size="sm" onClick={() => setExportDialogOpen(true)} disabled={!hasSelection && !activeImageId}>
          <Download aria-hidden="true" />
          <span className="hidden sm:inline">Export</span>
        </Button>
        <DropdownMenu>
          <IconTooltip label="More actions">
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="More actions">
                <MoreVertical />
              </Button>
            </DropdownMenuTrigger>
          </IconTooltip>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setImportDialogOpen(true)}>Import Photos…</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setShortcutsHelpOpen(true)}>Keyboard Shortcuts</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setSettingsOpen(true)}>Settings</DropdownMenuItem>
            <DropdownMenuItem disabled={projectMode !== "directory"} onSelect={() => void handleWriteSidecars()}>
              <FileDown className="mr-2 size-4" aria-hidden="true" />
              Write Sidecars (JSON + XMP)
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={closeProject}>Close Project</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
