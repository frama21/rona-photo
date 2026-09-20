import { useEffect, useState } from "react"
import { useAppStore } from "@shared/store"
import type { GpuBackend } from "@shared/store"
import { detectWebGPU } from "@engine/render/webgpu-support"
import { DEFAULT_PREVIEW_RESOLUTION, PREVIEW_RESOLUTION_CHOICES } from "@shared/config/constants"
import { cn } from "@shared/lib/cn"
import { requestNotifyPermission } from "@shared/lib/notify"
import {
  Button,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Separator,
  Switch,
  toast
} from "@shared/ui"
import { DeveloperSubsection } from "./DeveloperSubsection"
import { useT } from "@shared/i18n"

/** Quality presets for the export dialog's starting value (UID §14.4). */
const EXPORT_QUALITY_CHOICES = [
  { value: 100, label: "100% — maximum" },
  { value: 92, label: "92% — high" },
  { value: 85, label: "85% — recommended" },
  { value: 75, label: "75% — smaller files" },
  { value: 60, label: "60% — web preview" }
]

export function PerformanceSection() {
  const t = useT()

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
      if (!granted) toast({ type: "info", title: t("settings.performance-section.notifications-are-blocked-in") })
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
    toast({ type: "success", title: t("settings.performance-section.settings-reset-to-defaults") })
  }

  return (
    <div className="space-y-3">
      <Label className="text-sm" htmlFor="preview-resolution">
        {t("settings.performance-section.preview-resolution")}
      </Label>
      <Select
        value={String(previewResolution)}
        onValueChange={v => updateProjectSettings({ previewResolution: Number(v) })}
        disabled={!projectId}
      >
        <SelectTrigger
          id="preview-resolution"
          className="w-48"
          aria-label={t("settings.performance-section.preview-resolution")}
        >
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
        {t("settings.performance-section.default-export-quality")}
      </Label>
      <Select value={String(defaultExportQuality)} onValueChange={v => setDefaultExportQuality(Number(v))}>
        <SelectTrigger
          id="default-export-quality"
          className="w-48"
          aria-label={t("settings.performance-section.default-export-quality")}
        >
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
      <p className="text-xs text-muted-foreground">{t("settings.performance-section.where-the-quality-slider")}</p>

      <Label className="block pt-1 text-sm" htmlFor="gpu-backend">
        {t("settings.performance-section.gpu-rendering")}
      </Label>
      <Select value={gpuBackend} onValueChange={v => setGpuBackend(v as GpuBackend)}>
        <SelectTrigger
          id="gpu-backend"
          className="w-48"
          aria-label={t("settings.performance-section.gpu-rendering-backend")}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="auto">{t("settings.performance-section.auto-recommended")}</SelectItem>
          <SelectItem value="webgpu">{t("settings.performance-section.webgpu")}</SelectItem>
          <SelectItem value="webgl2">{t("settings.performance-section.webgl2")}</SelectItem>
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
            {t("settings.performance-section.takes-effect-the-next")}
          </>
        )}
      </p>

      <Separator />
      <div className="flex items-center justify-between gap-3">
        <div>
          <Label htmlFor="notify-on-export" className="text-sm">
            {t("settings.performance-section.notify-when-export-finishes")}
          </Label>
          <p className="text-xs text-muted-foreground">
            {t("settings.performance-section.a-system-notification-for")}
          </p>
        </div>
        <Switch id="notify-on-export" checked={notifyOnExport} onCheckedChange={handleNotifyToggle} />
      </div>

      <Separator />
      <Button variant="outline" size="sm" onClick={handleReset}>
        {t("settings.performance-section.reset-to-defaults")}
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
