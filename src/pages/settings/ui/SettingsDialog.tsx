/** Settings dialog (UID §14.4): left section nav + content pane. */
import { useEffect, useState } from "react"
import { Check, Moon, Sun } from "lucide-react"
import { useAppStore } from "@shared/store"
import type { AccentColor, GpuBackend, InterfaceDensity, SettingsSection, Theme } from "@shared/store"
import { getRecentProjects } from "@features/catalog"
import { detectWebGPU } from "@features/image-processing"
import { storageBackend } from "@shared/api/storage"
import {
  APP_NAME,
  APP_VERSION,
  DB_VERSION,
  DEFAULT_PREVIEW_RESOLUTION,
  PREVIEW_RESOLUTION_CHOICES
} from "@shared/config/constants"
import { cn } from "@shared/lib/cn"
import { requestNotifyPermission } from "@shared/lib/notify"
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Switch,
  toast,
  ToggleGroup,
  ToggleGroupItem
} from "@shared/ui"

/** Quality presets for the export dialog's starting value (UID §14.4). */
const EXPORT_QUALITY_CHOICES = [
  { value: 100, label: "100% — maximum" },
  { value: 92, label: "92% — high" },
  { value: 85, label: "85% — recommended" },
  { value: 75, label: "75% — smaller files" },
  { value: 60, label: "60% — web preview" }
]

const SECTIONS: Array<{ id: SettingsSection; label: string }> = [
  { id: "general", label: "General" },
  { id: "appearance", label: "Appearance" },
  { id: "performance", label: "Performance" },
  { id: "shortcuts", label: "Shortcuts" },
  { id: "storage", label: "Storage" },
  { id: "about", label: "About" }
]

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right text-foreground">{value}</span>
    </div>
  )
}

function GeneralSection() {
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

// Each swatch reads the single --selection-<id> token from tokens.css (no
// duplicated literals), so the picker can't drift from the live accent. Amber is
// first — it is LUMEN's default accent and matches the primary sodium.
const ACCENTS: Array<{ id: AccentColor; label: string }> = [
  { id: "amber", label: "Amber" },
  { id: "blue", label: "Blue" },
  { id: "violet", label: "Violet" },
  { id: "emerald", label: "Emerald" },
  { id: "rose", label: "Rose" }
]

function AppearanceSection() {
  const theme = useAppStore(s => s.ui.theme)
  const setTheme = useAppStore(s => s.ui.setTheme)
  const accentColor = useAppStore(s => s.ui.accentColor)
  const setAccentColor = useAppStore(s => s.ui.setAccentColor)
  const density = useAppStore(s => s.ui.density)
  const setDensity = useAppStore(s => s.ui.setDensity)

  return (
    <div className="space-y-3">
      <span id="settings-theme-label" className="text-sm font-medium leading-none">
        Theme
      </span>
      <ToggleGroup
        type="single"
        value={theme}
        onValueChange={v => {
          if (v) setTheme(v as Theme)
        }}
        aria-label="Theme"
        className="justify-start"
      >
        <ToggleGroupItem value="light" aria-label="Light theme" className="gap-1.5 text-xs">
          <Sun className="size-4" /> Light
        </ToggleGroupItem>
        <ToggleGroupItem value="dark" aria-label="Dark theme" className="gap-1.5 text-xs">
          <Moon className="size-4" /> Dark
        </ToggleGroupItem>
      </ToggleGroup>

      <span className="block pt-1 text-sm font-medium leading-none">Accent color</span>
      <div role="radiogroup" aria-label="Accent color" className="flex items-center gap-2">
        {ACCENTS.map(accent => {
          const selected = accent.id === accentColor
          return (
            <button
              key={accent.id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={accent.label}
              title={accent.label}
              onClick={() => setAccentColor(accent.id)}
              className={cn(
                "flex size-7 items-center justify-center rounded-full transition-shadow",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                selected && "ring-2 ring-foreground ring-offset-2 ring-offset-background"
              )}
              style={{ backgroundColor: `hsl(var(--selection-${accent.id}))` }}
            >
              {selected && <Check className="size-4 text-white" aria-hidden="true" />}
            </button>
          )
        })}
      </div>
      <p className="text-xs text-muted-foreground">
        Tints selection rings, the active sidebar row, and drop targets.
      </p>

      <span className="block pt-1 text-sm font-medium leading-none">Interface density</span>
      <ToggleGroup
        type="single"
        value={density}
        onValueChange={v => {
          if (v) setDensity(v as InterfaceDensity)
        }}
        aria-label="Interface density"
        className="justify-start"
      >
        <ToggleGroupItem value="compact" className="text-xs">
          Compact
        </ToggleGroupItem>
        <ToggleGroupItem value="normal" className="text-xs">
          Normal
        </ToggleGroupItem>
      </ToggleGroup>
      <p className="text-xs text-muted-foreground">
        Compact tightens spacing and type so more of a panel fits on screen.
      </p>
    </div>
  )
}

function DeveloperSubsection() {
  const hasProject = useAppStore(s => s.catalog.projectId !== null)
  const [seedCount, setSeedCount] = useState("10000")
  const [seeding, setSeeding] = useState(false)

  const handleSeed = async () => {
    const count = Math.floor(Number(seedCount))
    if (!Number.isFinite(count) || count < 1) {
      toast({ type: "warning", title: "Enter a photo count of at least 1" })
      return
    }
    const opId = `seed-demo-${Date.now()}`
    setSeeding(true)
    useAppStore.getState().status.startOperation(opId, `Seeding ${count.toLocaleString()} demo photos…`)
    try {
      // Dynamic import: this block only renders under import.meta.env.DEV, so the seeder is absent from production bundles.
      const { seedDemoCatalog } = await import("@features/catalog/dev/seed-demo")
      await seedDemoCatalog(count, done => {
        useAppStore.getState().status.updateOperation(opId, Math.round((done / count) * 100))
      })
      useAppStore.getState().status.completeOperation(opId)
      toast({ type: "success", title: `Seeded ${count.toLocaleString()} demo photos` })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      useAppStore.getState().status.failOperation(opId, message)
      toast({ type: "error", title: "Demo seeding failed", description: message })
    } finally {
      setSeeding(false)
    }
  }

  const handleRemove = () => {
    const { catalog } = useAppStore.getState()
    const ids = catalog.images.filter(img => img.fileName.startsWith("DEMO_")).map(img => img.id)
    if (ids.length === 0) {
      toast({ type: "info", title: "No demo photos found" })
      return
    }
    catalog.removeImages(ids)
    toast({ type: "success", title: `Removed ${ids.length.toLocaleString()} demo photos` })
  }

  return (
    <div className="space-y-3">
      <Label className="text-sm" htmlFor="seed-demo-count">
        Developer
      </Label>
      <p className="text-xs text-muted-foreground">
        Seed synthetic DEMO_* photos for the 10k stress test (dev builds only).
      </p>
      <div className="flex items-center gap-2">
        <Input
          id="seed-demo-count"
          type="number"
          min={1}
          step={1}
          value={seedCount}
          onChange={e => setSeedCount(e.target.value)}
          className="w-28"
          aria-label="Number of demo photos to seed"
        />
        <Button variant="outline" size="sm" onClick={() => void handleSeed()} disabled={!hasProject || seeding}>
          {seeding ? "Seeding…" : "Seed demo catalog"}
        </Button>
      </div>
      <Button variant="outline" size="sm" onClick={handleRemove} disabled={!hasProject || seeding}>
        Remove demo photos
      </Button>
      {!hasProject && <p className="text-xs text-muted-foreground">Open a project to seed demo photos.</p>}
    </div>
  )
}

function PerformanceSection() {
  const projectId = useAppStore(s => s.catalog.projectId)
  const previewResolution = useAppStore(s => s.catalog.projectSettings.previewResolution)
  const updateProjectSettings = useAppStore(s => s.catalog.updateProjectSettings)
  const defaultExportQuality = useAppStore(s => s.ui.defaultExportQuality)
  const setDefaultExportQuality = useAppStore(s => s.ui.setDefaultExportQuality)
  const gpuBackend = useAppStore(s => s.ui.gpuBackend)
  const setGpuBackend = useAppStore(s => s.ui.setGpuBackend)
  const notifyOnExport = useAppStore(s => s.ui.notifyOnExport)
  const setNotifyOnExport = useAppStore(s => s.ui.setNotifyOnExport)
  const resetPreferences = useAppStore(s => s.ui.resetPreferences)

  // Turning it on requests permission; keep the switch off if the user denies.
  const handleNotifyToggle = (on: boolean): void => {
    if (!on) {
      setNotifyOnExport(false)
      return
    }
    void requestNotifyPermission().then(granted => {
      setNotifyOnExport(granted)
      if (!granted) toast({ type: "info", title: "Notifications are blocked in your browser" })
    })
  }

  const [webgpuSupported, setWebgpuSupported] = useState<boolean | null>(null)
  useEffect(() => {
    let cancelled = false
    void detectWebGPU().then(ok => {
      if (!cancelled) setWebgpuSupported(ok)
    })
    return () => {
      cancelled = true
    }
  }, [])

  // Preview resolution is project-scoped while the rest are app-wide, so a
  // reset only touches it when a project is actually open to receive it.
  const handleReset = () => {
    resetPreferences()
    if (projectId) updateProjectSettings({ previewResolution: DEFAULT_PREVIEW_RESOLUTION })
    toast({ type: "success", title: "Settings reset to defaults" })
  }

  return (
    <div className="space-y-3">
      <Label className="text-sm" htmlFor="preview-resolution">
        Preview resolution
      </Label>
      <Select
        value={String(previewResolution)}
        onValueChange={v => updateProjectSettings({ previewResolution: Number(v) })}
        disabled={!projectId}
      >
        <SelectTrigger id="preview-resolution" className="w-48" aria-label="Preview resolution">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {PREVIEW_RESOLUTION_CHOICES.map(choice => (
            <SelectItem key={choice.value} value={String(choice.value)}>
              {choice.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">
        {projectId
          ? "Saved with this project. Applies to previews generated from now on — photos already imported keep their existing previews until re-imported."
          : "Open a project to change its preview resolution."}
      </p>

      <Label className="block pt-1 text-sm" htmlFor="default-export-quality">
        Default export quality
      </Label>
      <Select value={String(defaultExportQuality)} onValueChange={v => setDefaultExportQuality(Number(v))}>
        <SelectTrigger id="default-export-quality" className="w-48" aria-label="Default export quality">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {EXPORT_QUALITY_CHOICES.map(q => (
            <SelectItem key={q.value} value={String(q.value)}>
              {q.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">
        Where the quality slider starts for new JPEG and WebP exports.
      </p>

      <Label className="block pt-1 text-sm" htmlFor="gpu-backend">
        GPU rendering
      </Label>
      <Select value={gpuBackend} onValueChange={v => setGpuBackend(v as GpuBackend)}>
        <SelectTrigger id="gpu-backend" className="w-48" aria-label="GPU rendering backend">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="auto">Auto (recommended)</SelectItem>
          <SelectItem value="webgpu">WebGPU</SelectItem>
          <SelectItem value="webgl2">WebGL2</SelectItem>
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">
        {webgpuSupported === null ? (
          "Checking WebGPU support…"
        ) : (
          <>
            <span className={cn("font-medium", webgpuSupported ? "text-status-success" : "text-muted-foreground")}>
              {webgpuSupported ? "WebGPU supported on this device." : "WebGPU not available on this device."}
            </span>{" "}
            {gpuBackend === "auto"
              ? webgpuSupported
                ? "Auto uses WebGPU, falling back to WebGL2 on failure."
                : "Auto uses WebGL2 here."
              : gpuBackend === "webgpu"
                ? "Forced WebGPU — falls back to WebGL2 if it can't initialise."
                : "Forced WebGL2."}{" "}
            Takes effect the next time an image opens in Develop.
          </>
        )}
      </p>

      <Separator />
      <div className="flex items-center justify-between gap-3">
        <div>
          <Label htmlFor="notify-on-export" className="text-sm">
            Notify when export finishes
          </Label>
          <p className="text-xs text-muted-foreground">
            A system notification for a background export/enhance, when this tab isn&apos;t focused.
          </p>
        </div>
        <Switch id="notify-on-export" checked={notifyOnExport} onCheckedChange={handleNotifyToggle} />
      </div>

      <Separator />
      <Button variant="outline" size="sm" onClick={handleReset}>
        Reset to Defaults
      </Button>
      <p className="text-xs text-muted-foreground">
        Restores theme, accent, density, export quality and panel layout
        {projectId ? ", plus this project's preview resolution." : "."}
      </p>

      {import.meta.env.DEV && (
        <>
          <Separator />
          <DeveloperSubsection />
        </>
      )}
    </div>
  )
}

function ShortcutsSection() {
  const setShortcutsHelpOpen = useAppStore(s => s.ui.setShortcutsHelpOpen)
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        LUMEN supports Lightroom-style keyboard shortcuts for rating, flagging, and editing.
      </p>
      <Button variant="outline" size="sm" onClick={() => setShortcutsHelpOpen(true)}>
        View Keyboard Shortcuts
      </Button>
    </div>
  )
}

function StorageSection() {
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [projectCount, setProjectCount] = useState<number | null>(null)

  useEffect(() => {
    let cancelled = false
    if (navigator.storage?.persisted) {
      navigator.storage
        .persisted()
        .then(p => {
          if (!cancelled) setPersisted(p)
        })
        .catch(() => undefined)
    } else {
      setPersisted(false)
    }
    getRecentProjects()
      .then(list => {
        if (!cancelled) setProjectCount(list.length)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="space-y-3">
      <Row
        label="Storage backend"
        value={storageBackend() === "opfs" ? "OPFS (Origin Private File System)" : "IndexedDB"}
      />
      <Row
        label="Persistent storage"
        value={persisted === null ? "Checking…" : persisted ? "Granted" : "Not granted"}
      />
      <Row label="Projects" value={projectCount === null ? "—" : projectCount.toLocaleString()} />
      {persisted === false && (
        <p className="text-xs text-status-warning">
          Without persistent storage the browser may evict project data under storage pressure.
        </p>
      )}
    </div>
  )
}

function AboutSection() {
  return (
    <div className="space-y-3">
      <Row label="Version" value={APP_VERSION} />
      <Row label="Database format" value={DB_VERSION} />
      <Separator />
      <p className="text-sm text-foreground">LUMEN is a fully client-side photo editor.</p>
      <p className="text-sm text-muted-foreground">
        Your photos never leave this device — all decoding, editing, and storage happens locally in your browser.
      </p>
    </div>
  )
}

export function SettingsDialog() {
  const open = useAppStore(s => s.ui.settingsOpen)
  const setOpen = useAppStore(s => s.ui.setSettingsOpen)
  // The section lives in the store so callers can deep-link into it — the
  // Welcome footer's About link opens this dialog already on About.
  const section = useAppStore(s => s.ui.settingsSection)
  const setSection = useAppStore(s => s.ui.setSettingsSection)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription className="sr-only">Application settings and preferences</DialogDescription>
        </DialogHeader>
        <div className="flex min-h-72 gap-4">
          <nav aria-label="Settings sections" className="w-36 shrink-0 border-r border-panel-border pr-2">
            <ul className="space-y-0.5">
              {SECTIONS.map(s => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => setSection(s.id)}
                    aria-current={section === s.id ? "true" : undefined}
                    className={cn(
                      "w-full rounded-md px-2.5 py-1.5 text-left text-sm transition-colors",
                      section === s.id
                        ? "bg-accent text-accent-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    {s.label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          <div className="min-w-0 flex-1 py-1">
            {section === "general" && <GeneralSection />}
            {section === "appearance" && <AppearanceSection />}
            {section === "performance" && <PerformanceSection />}
            {section === "shortcuts" && <ShortcutsSection />}
            {section === "storage" && <StorageSection />}
            {section === "about" && <AboutSection />}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
