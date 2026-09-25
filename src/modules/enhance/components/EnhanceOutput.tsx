import type { EnhanceMode } from "@/shared/services/enhance/types/enhance-image.types"
import { Label, ToggleGroup, ToggleGroupItem } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { useEnhanceTargets } from "../hooks/use-enhance-targets.hook"
import { useEnhanceStore } from "../stores/enhance.store"

/** Duplicate or replace, with what that means for this many photos. */
export function EnhanceOutput() {
  const t = useT()
  const { rawCount } = useEnhanceTargets()
  const mode = useEnhanceStore(s => s.mode)
  return (
    <div>
      <Label className="text-xs">{t("ai.enhancement-dialog.output")}</Label>
      <ToggleGroup
        type="single"
        value={mode}
        onValueChange={v => v && useEnhanceStore.getState().set({ mode: v as EnhanceMode })}
        className="mt-2 justify-start"
      >
        <ToggleGroupItem value="duplicate" className="px-4 text-xs">
          {t("ai.enhancement-dialog.duplicate")}
        </ToggleGroupItem>
        <ToggleGroupItem value="replace" className="px-4 text-xs">
          {t("ai.enhancement-dialog.replace")}
        </ToggleGroupItem>
      </ToggleGroup>
      <p className="mt-1.5 text-xs text-muted-foreground">
        {mode === "duplicate"
          ? rawCount > 1
            ? t("ai.enhancement-dialog.duplicate-many")
            : t("ai.enhancement-dialog.duplicate-one")
          : rawCount > 1
            ? t("ai.enhancement-dialog.replace-many")
            : t("ai.enhancement-dialog.replace-one")}
      </p>
    </div>
  )
}
