import { useAppStore } from "@/app/stores"
import { Progress, Spinner } from "@/shared/components/ui"

/** The running operation (an import after Open folder), with its progress. */
export function ImportProgress() {
  const operations = useAppStore(s => s.status.operations)
  const running = operations.find(op => op.state === "running")
  if (!running) return null
  return (
    <div className="flex w-80 items-center justify-center gap-2 text-xs text-muted-foreground">
      <Spinner />
      <span className="truncate">{running.label}</span>
      {running.progress >= 0 && (
        <Progress value={running.progress} className="w-24 shrink-0" aria-label={running.label} />
      )}
    </div>
  )
}
