import { useT } from "@/shared/i18n"
import { useEnhanceTargets } from "../hooks/use-enhance-targets.hook"

/** How many photos this run affects (RAW only), and how many are skipped. */
export function EnhanceCount() {
  const t = useT()
  const { rawCount, skipped } = useEnhanceTargets()
  const countLabel =
    rawCount === 0
      ? "No RAW photos selected"
      : `${rawCount} RAW photo${rawCount === 1 ? "" : "s"} will be enhanced`
  return (
    <div className="flex items-center gap-2 rounded-md border border-panel-border bg-panel/60 px-3 py-2 text-xs">
      <span className="font-medium text-foreground">{countLabel}</span>
      {skipped > 0 ? (
        <span className="text-muted-foreground">· {t("ai.enhancement-dialog.skipped", { count: skipped })}</span>
      ) : null}
    </div>
  )
}
