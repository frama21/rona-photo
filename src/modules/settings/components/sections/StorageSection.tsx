import { useEffect, useState } from "react"
import { getRecentProjects } from "@/shared/services/catalog"
import { storageBackend } from "@/core/storage/services/storage.service"
import { Row } from "./parts"
import { useLocale, useT } from "@/shared/i18n"
import { formatNumber } from "@/shared/helpers/format.helper"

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

  let persistedLabel = t("settings.storage-section.checking")
  if (persisted !== null)
    persistedLabel = persisted ? t("settings.storage-section.allowed") : t("settings.storage-section.not-allowed")

  return (
    <div className="space-y-3">
      <Row
        label={t("settings.storage-section.storage-backend")}
        value={storageBackend() === "opfs" ? "OPFS (Origin Private File System)" : "IndexedDB"}
      />
      <Row label={t("settings.storage-section.persistent-storage")} value={persistedLabel} />
      <Row
        label={t("settings.storage-section.projects")}
        value={projectCount === null ? "—" : formatNumber(projectCount, locale)}
      />
      {persisted === false && (
        <p className="text-xs text-status-warning">
          {t("settings.storage-section.without-persistent-storage-the")}
        </p>
      )}
    </div>
  )
}
