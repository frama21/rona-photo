import { useEffect, useState } from "react"
import { getRecentProjects } from "@/shared/services/catalog"
import { storageBackend } from "@/core/storage/services/storage.service"
import { FileDown, ShieldCheck } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { Button, toast } from "@/shared/components/ui"
import { writeSidecar } from "@/shared/services/catalog"
import { Row } from "./Parts"
import { useLocale, useT } from "@/shared/i18n"
import { formatNumber } from "@/shared/helpers/format.helpers"

export function StorageSection() {
  const t = useT()
  const locale = useLocale()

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

  const projectMode = useAppStore(s => s.catalog.projectMode)

  /** Asks the browser for persistent storage and shows the outcome. */
  const handleRequestPersist = async () => {
    try {
      const granted = await navigator.storage.persist()
      setPersisted(granted)
      toast(
        granted
          ? { type: "success", title: t("settings.storage-section.persistent-granted") }
          : { type: "info", title: t("settings.storage-section.persistent-denied") }
      )
    } catch {
      toast({ type: "info", title: t("settings.storage-section.persistent-denied") })
    }
  }

  /** Writes sidecars for the selected (or active) photos; folder-bound projects only. */
  const handleWriteSidecars = async () => {
    const catalog = useAppStore.getState().catalog
    const activeIds = catalog.activeImageId ? [catalog.activeImageId] : []
    const ids = catalog.selectedImageIds.length > 0 ? catalog.selectedImageIds : activeIds
    const records = catalog.images.filter(img => ids.includes(img.id))
    if (records.length === 0) {
      toast({ type: "info", title: t("shell.top-navbar.no-photos-selected") })
      return
    }
    let written = 0
    for (const record of records) {
      if (await writeSidecar(record)) written++
    }
    if (written > 0) toast({ type: "success", title: t("shell.top-navbar.sidecars-written", { count: written }) })
    else toast({ type: "error", title: t("shell.top-navbar.no-sidecars-written") })
  }

  let persistedLabel = t("settings.storage-section.checking")
  if (persisted !== null)
    persistedLabel = persisted ? t("settings.storage-section.allowed") : t("settings.storage-section.not-allowed")

  return (
    <div className="space-y-4">
      <Row
        label={t("settings.storage-section.storage-backend")}
        value={storageBackend() === "opfs" ? "OPFS (Origin Private File System)" : "IndexedDB"}
      />
      <Row label={t("settings.storage-section.persistent-storage")} value={persistedLabel} />
      <Row
        label={t("settings.storage-section.projects")}
        value={projectCount === null ? "—" : formatNumber(projectCount, locale)}
      />
      <div className="space-y-2">
        <Button
          variant="outlined"
          size="regular"
          disabled={projectMode !== "directory"}
          prependIcon={<FileDown aria-hidden="true" />}
          onClick={() => void handleWriteSidecars()}
        >
          {t("shell.top-navbar.write-sidecars-json-xmp")}
        </Button>
        {projectMode !== "directory" && (
          <p className="text-xs text-muted-foreground">{t("settings.storage-section.sidecar-hint")}</p>
        )}
      </div>
      {persisted === false && (
        <div className="space-y-2">
          <p className="text-xs text-status-warning">
            {t("settings.storage-section.without-persistent-storage-the")}
          </p>
          {typeof navigator.storage?.persist === "function" && (
            <Button
              variant="outlined"
              size="regular"
              prependIcon={<ShieldCheck aria-hidden="true" />}
              onClick={() => void handleRequestPersist()}
            >
              {t("settings.storage-section.request-persistent")}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
