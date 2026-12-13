import type { EnhanceMode } from "@/shared/services/enhance/types/enhance-image.types"
import { Label, SegmentedControl } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useEnhanceTargets } from "../hooks/use-enhance-targets.hook"
import { useEnhanceStore } from "../stores/enhance.store"

/** Duplicate or replace, with what that means for this many photos. */
export function EnhanceOutput() {
  const t = useT()
  const { rawCount } = useEnhanceTargets()
  const mode = useEnhanceStore(s => s.mode)
  const many = rawCount > 1
  let hint = many ? t("ai.enhancement-dialog.replace-many") : t("ai.enhancement-dialog.replace-one")
  if (mode === "duplicate") {
    hint = many ? t("ai.enhancement-dialog.duplicate-many") : t("ai.enhancement-dialog.duplicate-one")
  }
  return (
    <div>
      <Label className="text-sm">{t("ai.enhancement-dialog.output")}</Label>
      <div className="mt-2">
        <SegmentedControl
          fill
          label={t("ai.enhancement-dialog.output")}
          value={mode}
          onChange={v => useEnhanceStore.getState().set({ mode: v as EnhanceMode })}
          options={[
            { value: "duplicate", label: t("ai.enhancement-dialog.duplicate") },
            { value: "replace", label: t("ai.enhancement-dialog.replace") }
          ]}
        />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{hint}</p>
    </div>
  )
}
