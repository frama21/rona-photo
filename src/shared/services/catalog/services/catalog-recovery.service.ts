/**
 * The "Shared catalog is damaged" banner's action (design-system Banner, "Katalog rusak"): quarantine the damaged
 * file, restore the backup or start a new catalog, then let the open sync pick it up again.
 */
import { useAppStore } from "@/app/stores"
import { toast } from "@/shared/components/ui"
import { t } from "@/shared/i18n"
import { readCatalog, recoverCatalog } from "./catalog-file.service"
import { catalogRoot, syncCatalog } from "./catalog-sync.service"

/**
 * Recovers the open project's catalog and says how it went (a success toast, or an error toast and the banner stays).
 * @param mode - `backup` restores `.creative-suite.json.bak`; `fresh` starts a new catalog.
 * @returns True when recovered.
 */
export async function recoverFromBanner(mode: "backup" | "fresh"): Promise<boolean> {
  const root = catalogRoot()
  if (!root) return false
  try {
    await recoverCatalog(root, mode)
    if (catalogRoot() !== root) return true // another project was opened meanwhile; this one reads it when it opens
    const { catalog } = useAppStore.getState()
    catalog.setCatalogStatus((await readCatalog(root)).status === "none" ? "none" : "valid")
    // The catalog is opened again: it is adopted, and a fresh one is written from the project.
    await syncCatalog(root, catalog.images, catalog.collections, catalog.projectId ?? undefined)
    toast({ type: "success", title: t(mode === "backup" ? "catalog.recovered-toast" : "catalog.fresh-toast") })
    return true
  } catch (err) {
    console.warn("[Catalog] recovery failed:", err)
    toast({ type: "error", title: t("catalog.recover-failed-toast") })
    return false
  }
}
