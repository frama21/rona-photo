import { useEffect, useState } from "react"
import { getRecentProjects } from "@features/catalog"
import { storageBackend } from "@shared/api/storage"
import { Row } from "./parts"
import { useT } from "@shared/i18n"

export function StorageSection() {
  const t = useT()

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
        label={t("settings.storage-section.storage-backend")}
        value={storageBackend() === "opfs" ? "OPFS (Origin Private File System)" : "IndexedDB"}
      />
      <Row
        label={t("settings.storage-section.persistent-storage")}
        value={persisted === null ? "Checking…" : persisted ? "Granted" : "Not granted"}
      />
      <Row
        label={t("settings.storage-section.projects")}
        value={projectCount === null ? "—" : projectCount.toLocaleString()}
      />
      {persisted === false && (
        <p className="text-xs text-status-warning">
          {t("settings.storage-section.without-persistent-storage-the")}
        </p>
      )}
    </div>
  )
}
