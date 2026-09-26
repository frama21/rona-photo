import { useAppStore } from "@/app/stores"
import { Progress } from "@/shared/components/ui"

/** The running import's label and progress bar. */
export function ImportProgress() {
  const importOp = useAppStore(s =>
    s.status.operations.find(o => o.id.startsWith("import-") && o.state === "running")
  )
  if (!importOp) return null
  return (
    <div className="flex flex-col gap-1.5">
      <p className="text-xs text-muted-foreground">{importOp.label}</p>
      <Progress value={importOp.progress < 0 ? 0 : importOp.progress} />
    </div>
  )
}
