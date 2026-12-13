import { useEffect, useState } from "react"
import { useAppStore } from "@/app/stores"
import type { GpuBackend } from "@/app/stores"
import { detectWebGPU } from "@/core/render/services/webgpu-support.service"
import { DEFAULT_PREVIEW_RESOLUTION, PREVIEW_RESOLUTION_CHOICES } from "@/app/config/app.config"
import { cn } from "@/shared/helpers/cn.helpers"
import { requestNotifyPermission } from "@/shared/helpers/notify.helpers"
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
} from "@/shared/components/ui"
import { DeveloperSubsection } from "./DeveloperSubsection"
import { useT } from "@/shared/i18n"
import { EXPORT_QUALITY_CHOICES } from "./constants/performance-section.constants"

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
  /**
   * Turns export notifications on (asking for permission) or off.
   * @param on - The switch's new state.
   */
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
  /** Resets preferences and the preview resolution to their defaults. */
  const handleReset = () => {
    resetPreferences()
    if (projectId) updateProjectSettings({ previewResolution: DEFAULT_PREVIEW_RESOLUTION })
    toast({ type: "success", title: t("settings.performance-section.settings-reset-to-defaults") })
  }

  let backendNote = t("settings.performance-section.forced-webgl2")
  if (gpuBackend === "auto") {
    backendNote = webgpuSupported
      ? t("settings.performance-section.auto-webgpu")
      : t("settings.performance-section.auto-webgl2")
  } else if (gpuBackend === "webgpu") {
    backendNote = t("settings.performance-section.forced-webgpu")
  }

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Label className="block text-sm" htmlFor="preview-resolution">
          {t("settings.performance-section.preview-resolution")}
        </Label>
        <Select
          value={String(previewResolution)}
          onValueChange={v => updateProjectSettings({ previewResolution: Number(v) })}
          disabled={!projectId}
        >
          <SelectTrigger
            size="regular"
            id="preview-resolution"
            className="w-full sm:w-72"
            aria-label={t("settings.performance-section.preview-resolution")}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PREVIEW_RESOLUTION_CHOICES.map(choice => (
              <SelectItem key={choice.value} value={String(choice.value)}>
                {t(choice.labelKey)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">
          {projectId
            ? t("settings.performance-section.preview-saved")
            : t("settings.performance-section.preview-open-project")}
        </p>
      </div>

      <div className="space-y-2">
        <Label className="block text-sm" htmlFor="default-export-quality">
          {t("settings.performance-section.default-export-quality")}
        </Label>
        <Select value={String(defaultExportQuality)} onValueChange={v => setDefaultExportQuality(Number(v))}>
          <SelectTrigger
            size="regular"
            id="default-export-quality"
            className="w-full sm:w-72"
            aria-label={t("settings.performance-section.default-export-quality")}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {EXPORT_QUALITY_CHOICES.map(q => (
              <SelectItem key={q.value} value={String(q.value)}>
                {t(q.labelKey)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">
          {t("settings.performance-section.where-the-quality-slider")}
        </p>
      </div>

      <div className="space-y-2">
        <Label className="block text-sm" htmlFor="gpu-backend">
          {t("settings.performance-section.gpu-rendering")}
        </Label>
        <Select value={gpuBackend} onValueChange={v => setGpuBackend(v as GpuBackend)}>
          <SelectTrigger
            size="regular"
            id="gpu-backend"
            className="w-full sm:w-72"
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
            t("settings.performance-section.webgpu-checking")
          ) : (
            <>
              <span
                className={cn("font-medium", webgpuSupported ? "text-status-success" : "text-muted-foreground")}
              >
                {webgpuSupported
                  ? t("settings.performance-section.webgpu-yes")
                  : t("settings.performance-section.webgpu-no")}
              </span>{" "}
              {backendNote} {t("settings.performance-section.takes-effect-the-next")}
            </>
          )}
        </p>
      </div>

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
      <div className="space-y-2">
        <Button variant="outlined" size="regular" onClick={handleReset}>
          {t("settings.performance-section.reset-to-defaults")}
        </Button>
        <p className="text-xs text-muted-foreground">
          {projectId
            ? t("settings.performance-section.reset-note-project")
            : t("settings.performance-section.reset-note")}
        </p>
      </div>

      {import.meta.env.DEV && (
        <>
          <Separator />
          <DeveloperSubsection />
        </>
      )}
    </div>
  )
}
