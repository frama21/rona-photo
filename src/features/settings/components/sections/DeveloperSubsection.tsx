import { useState } from "react"
import { useAppStore } from "@/app/stores"
import { Button, Input, Label, toast } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"

/** Dev-build-only tools: seed and remove synthetic demo photos for the 10k stress test. */
export function DeveloperSubsection() {
  const t = useT()
  const hasProject = useAppStore(s => s.catalog.projectId !== null)
  const [seedCount, setSeedCount] = useState("10000")
  const [seeding, setSeeding] = useState(false)

  /** Seeds the typed number of demo photos into the open project. */
  const handleSeed = async () => {
    const count = Math.floor(Number(seedCount))
    if (!Number.isFinite(count) || count < 1) {
      toast({ type: "warning", title: t("settings.developer.count-invalid") })
      return
    }
    const opId = `seed-demo-${Date.now()}`
    setSeeding(true)
    useAppStore
      .getState()
      .status.startOperation(opId, t("settings.developer.seeding-progress", { count: count.toLocaleString() }))
    try {
      // Dynamic import: this block only renders under import.meta.env.DEV, so the seeder is absent from production bundles.
      // Deep import on purpose (not in catalog's public API): keeps the seeder out of dist (SRS-ARC-010).
      const { seedDemoCatalog } = await import("@/shared/services/catalog/dev/seed-demo.helpers")
      await seedDemoCatalog(count, done => {
        useAppStore.getState().status.updateOperation(opId, Math.round((done / count) * 100))
      })
      useAppStore.getState().status.completeOperation(opId)
      toast({ type: "success", title: t("settings.developer.seeded", { count: count.toLocaleString() }) })
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err)
      useAppStore.getState().status.failOperation(opId, message)
      toast({ type: "error", title: t("settings.developer.seed-failed"), description: message })
    } finally {
      setSeeding(false)
    }
  }

  /** Removes every seeded demo photo. */
  const handleRemove = () => {
    const { catalog } = useAppStore.getState()
    const ids = catalog.images.filter(img => img.fileName.startsWith("DEMO_")).map(img => img.id)
    if (ids.length === 0) {
      toast({ type: "info", title: t("settings.developer.none-found") })
      return
    }
    catalog.removeImages(ids)
    toast({ type: "success", title: t("settings.developer.removed", { count: ids.length.toLocaleString() }) })
  }

  return (
    <div className="space-y-2">
      <Label className="text-sm" htmlFor="seed-demo-count">
        {t("settings.developer.title")}
      </Label>
      <p className="text-xs text-muted-foreground">{t("settings.developer.hint")}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          size="regular"
          id="seed-demo-count"
          type="number"
          min={1}
          max={1000000}
          step={1}
          value={seedCount}
          onChange={e => setSeedCount(e.target.value)}
          className="w-28"
          aria-label={t("settings.developer.count-label")}
        />
        <Button
          variant="outlined"
          size="regular"
          onClick={() => void handleSeed()}
          disabled={!hasProject || seeding}
        >
          {seeding ? t("settings.developer.seeding") : t("settings.developer.seed")}
        </Button>
        <Button variant="outlined" size="regular" onClick={handleRemove} disabled={!hasProject || seeding}>
          {t("settings.developer.remove")}
        </Button>
      </div>
      {!hasProject && <p className="text-xs text-muted-foreground">{t("settings.developer.open-project")}</p>}
    </div>
  )
}
