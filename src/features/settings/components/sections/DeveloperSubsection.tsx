import { useState } from "react"
import { useAppStore } from "@/app/stores"
import { Button, Input, Label, toast } from "@/shared/components/ui"

/**
 * Dev-build-only tools: seed and remove synthetic demo photos for the 10k stress test. English only and outside the
 * message catalogue, so none of its text ships (check:dist).
 */
export function DeveloperSubsection() {
  const hasProject = useAppStore(s => s.catalog.projectId !== null)
  const [seedCount, setSeedCount] = useState("10000")
  const [seeding, setSeeding] = useState(false)

  /** Seeds the typed number of demo photos into the open project. */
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
      // Deep import on purpose (not in catalog's public API): keeps the seeder out of dist (SRS-ARC-010).
      const { seedDemoCatalog } = await import("@/shared/services/catalog/dev")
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

  /** Removes every seeded demo photo. */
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
    <div className="space-y-2">
      <Label className="text-sm" htmlFor="seed-demo-count">
        Developer
      </Label>
      <p className="text-xs text-muted-foreground">
        Seed synthetic DEMO_* photos for the 10k stress test (dev builds only).
      </p>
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
          aria-label="Number of demo photos to seed"
        />
        <Button
          variant="outlined"
          size="regular"
          onClick={() => void handleSeed()}
          disabled={!hasProject || seeding}
        >
          {seeding ? "Seeding…" : "Seed demo catalog"}
        </Button>
        <Button variant="outlined" size="regular" onClick={handleRemove} disabled={!hasProject || seeding}>
          Remove demo photos
        </Button>
      </div>
      {!hasProject && <p className="text-xs text-muted-foreground">Open a project to seed demo photos.</p>}
    </div>
  )
}
