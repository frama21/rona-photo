import { useEffect, useState } from "react"
import { getRecentProjects } from "@features/catalog"
import { storageBackend } from "@shared/api/storage"
import { Row } from "./parts"

export function StorageSection() {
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
