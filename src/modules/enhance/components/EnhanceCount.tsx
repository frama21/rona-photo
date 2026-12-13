import { useT } from "@/shared/i18n"
import { useEnhanceTargets } from "../hooks/use-enhance-targets.hook"

/** How many photos this run affects (RAW only), and how many are skipped. */
export function EnhanceCount() {
  const t = useT()
  const { rawCount, skipped } = useEnhanceTargets()
  const countLabel =
    rawCount === 0 ? t("ai.enhancement-dialog.count-none") : t("ai.enhancement-dialog.count", { count: rawCount })
  return (
    <div className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
      <span>{countLabel}</span>
      {skipped > 0 ? <span>({t("ai.enhancement-dialog.skipped", { count: skipped })})</span> : null}
    </div>
  )
}
