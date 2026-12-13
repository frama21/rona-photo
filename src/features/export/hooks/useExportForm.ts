/** State and handlers of the export dialog: settings, presets, watermark logo and destination. */

import { useEffect, useMemo, useState } from "react"
import type { ExportSettings, WatermarkKind, WatermarkSettings } from "@/shared/entities/preset"
import {
  canPickExportFolder,
  getLastExportFolder,
  getLastExportSettings,
  pickExportFolder,
  saveWatermarkImage,
  watermarkImageUrl
} from "../services/export.service"
import type { ExportDestinationKind, ExportView } from "@/features/export/types/export.types"
import { useAppStore } from "@/app/stores"
import { uuid } from "@/shared/helpers/uuid.helpers"
import { promptDialog, toast } from "@/shared/components/ui"
import { defaultSettings, mergeSettings } from "../helpers/export-form.helpers"
import { MAX_LOGO_BYTES } from "@/features/export/constants/export-form.constants"
import { t } from "@/shared/i18n"
import { errorMessage } from "@/core/helpers/error-message.helpers"
import { exportDeviceLimits } from "../helpers/export-hints.helpers"
import { effectiveExportSettings } from "../helpers/export-limits.helpers"
import { croppedDimensions } from "@/core/render/helpers/crop-math.helpers"
import { targetDimensions } from "@/core/export/helpers/export-dimensions.helpers"

/**
 * State and actions of the export dialog: settings, presets, destination and the photos to export.
 * @param open - Whether the dialog is open (loads the last settings when it opens).
 * @returns The form state and its handlers.
 */
export function useExportForm(open: boolean) {
  const images = useAppStore(s => s.catalog.images)
  const selectedImageIds = useAppStore(s => s.catalog.selectedImageIds)
  const activeImageId = useAppStore(s => s.catalog.activeImageId)
  const exportPresets = useAppStore(s => s.catalog.exportPresets)
  const projectMode = useAppStore(s => s.catalog.projectMode)

  const [settings, setSettings] = useState<ExportSettings>(() =>
    defaultSettings(useAppStore.getState().ui.defaultExportQuality)
  )
  const [presetId, setPresetId] = useState<string>("")
  // "main" = the settings; "watermark" = the watermark editor that replaces them inside the same dialog.
  const [view, setView] = useState<ExportView>("main")
  const [logoUrl, setLogoUrl] = useState<string | null>(null)

  // Destination is chosen once per export (UID §14.3 "Location"), so a batch
  // never opens one save dialog per photo.
  const canPickFolder = canPickExportFolder()
  // Phones and tablets: 8-bit, no PNG, and finished files go out through the share sheet (ADR-0026).
  const limits = useMemo(exportDeviceLimits, [])
  const fallbackKind: ExportDestinationKind = canPickFolder ? "folder" : "downloads"
  const [destinationKind, setDestinationKind] = useState<ExportDestinationKind>(
    limits.shareFirst ? "share" : fallbackKind
  )
  const [exportFolder, setExportFolder] = useState<FileSystemDirectoryHandle | null>(null)

  // Older saved settings predate `kind` — they were text watermarks
  const watermarkKind: WatermarkKind = settings.watermark.kind ?? "text"

  const records = useMemo(() => {
    if (selectedImageIds.length > 0) {
      const set = new Set(selectedImageIds)
      return images.filter(i => set.has(i.id))
    }
    const active = images.find(i => i.id === activeImageId)
    return active ? [active] : []
  }, [images, selectedImageIds, activeImageId])

  // Restore the last used settings + destination folder when the dialog opens
  useEffect(() => {
    if (!open) return
    setView("main")
    let cancelled = false
    getLastExportSettings().then(last => {
      if (cancelled || !last) return
      // Output sharpening always starts at None; only a preset sets it (owner decision, 2.5.1).
      setSettings({ ...mergeSettings(useAppStore.getState().ui.defaultExportQuality, last), sharpenFor: "none" })
    })
    getLastExportFolder().then(handle => {
      if (!cancelled && handle) setExportFolder(handle)
    })
    return () => {
      cancelled = true
    }
  }, [open])

  /**
   * Changes one export setting (the preset no longer applies).
   * @param key - The setting.
   * @param value - Its new value.
   */
  const update = <K extends keyof ExportSettings>(key: K, value: ExportSettings[K]) => {
    setSettings(prev => ({ ...prev, [key]: value }))
    setPresetId("")
  }

  /**
   * Changes one watermark setting (the preset no longer applies).
   * @param key - The watermark setting.
   * @param value - Its new value.
   */
  const updateWatermark = <K extends keyof WatermarkSettings>(key: K, value: WatermarkSettings[K]) => {
    setSettings(prev => ({ ...prev, watermark: { ...prev.watermark, [key]: value } }))
    setPresetId("")
  }

  /**
   * Stores the picked logo in project storage and keeps its ref (FR-EXP-002).
   * @param file - The picked logo.
   */
  const handleLogoUpload = async (file: File) => {
    if (file.size > MAX_LOGO_BYTES) {
      toast({
        type: "error",
        title: t("export.use-export-form.logo-too-large"),
        description: t("export.use-export-form.choose-an-image-under")
      })
      return
    }
    try {
      updateWatermark("imageRef", await saveWatermarkImage(file))
    } catch (err) {
      toast({
        type: "error",
        title: t("export.use-export-form.could-not-load-logo"),
        description: errorMessage(err)
      })
    }
  }

  // Preview thumbnail for the chosen logo; revoked when it changes
  useEffect(() => {
    const ref = settings.watermark.imageRef
    if (!ref || watermarkKind !== "image") {
      setLogoUrl(null)
      return
    }
    let url: string | null = null
    let cancelled = false
    watermarkImageUrl(ref).then(resolved => {
      if (cancelled) {
        if (resolved) URL.revokeObjectURL(resolved)
        return
      }
      url = resolved
      setLogoUrl(resolved)
    })
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [settings.watermark.imageRef, watermarkKind])

  /**
   * Loads an export preset into the form.
   * @param id - The preset id.
   */
  const applyPreset = (id: string) => {
    const preset = exportPresets.find(p => p.id === id)
    if (!preset) return
    setSettings(mergeSettings(useAppStore.getState().ui.defaultExportQuality, preset.settings))
    setPresetId(id)
  }

  /** Saves the current settings as a named export preset. */
  const savePreset = async () => {
    const label = t("export.use-export-form.preset-name")
    const name = await promptDialog({ title: label, label })
    if (!name) return
    const preset = { id: uuid(), name, settings }
    useAppStore.getState().catalog.addExportPreset(preset)
    setPresetId(preset.id)
    toast({ type: "success", title: t("common.preset-name-saved", { name: preset.name }) })
  }

  /** Deletes the selected export preset. */
  const deletePreset = () => {
    if (!presetId) return
    useAppStore.getState().catalog.deleteExportPreset(presetId)
    setPresetId("")
  }

  /** Picks the export folder and switches the destination to it. */
  const chooseFolder = async () => {
    const handle = await pickExportFolder()
    if (handle) {
      setExportFolder(handle)
      setDestinationKind("folder")
    }
  }

  // A saved preset asking for PNG/16-bit on such a device: exported as JPEG 100 / 8-bit, the preset untouched.
  const presetMapped = effectiveExportSettings(settings, limits).mapped

  // Copyright is always written; the switch adds the camera info ("all") or leaves copyright only.
  const cameraInfo = settings.metadata === "all"
  /**
   * Turns the camera info (camera, lens, exposure, date) on or off.
   * @param on - Include it.
   */
  const setCameraInfo = (on: boolean): void => {
    update("metadata", on ? "all" : "copyright")
  }

  // What the first photo will come out as, for the Size section.
  const first = records[0]
  const outputSize = useMemo(() => {
    if (!first) return null
    const crop = croppedDimensions(first.dimensions.width, first.dimensions.height, first.editSettings, true)
    return targetDimensions(crop.width, crop.height, settings)
  }, [first, settings])

  return {
    settings,
    limits,
    presetMapped,
    view,
    setView,
    cameraInfo,
    setCameraInfo,
    outputSize,
    update,
    updateWatermark,
    watermarkKind,
    logoUrl,
    handleLogoUpload,
    records,
    exportPresets,
    presetId,
    applyPreset,
    savePreset,
    deletePreset,
    projectMode,
    canPickFolder,
    destinationKind,
    setDestinationKind,
    exportFolder,
    setExportFolder,
    chooseFolder
  }
}
