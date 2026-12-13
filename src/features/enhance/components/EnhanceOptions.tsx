import { useEffect } from "react"
import { ScanSearch, ImageUpscale } from "lucide-react"
import { useAppStore } from "@/app/stores"
import { probeModel } from "@/shared/services/enhance/helpers/enhance-run.helpers"
import { useT } from "@/shared/i18n"
import { useEnhanceStore } from "../stores/enhance.store"
import { OptionCard } from "./OptionCard"

/** The two enhancement choices. Each opening starts from the defaults and re-checks which models are installed. */
export function EnhanceOptions() {
  const t = useT()
  const open = useAppStore(s => s.ui.enhanceDialogOpen)
  const selected = useEnhanceStore(s => s.selected)
  const models = useEnhanceStore(s => s.models)

  useEffect(() => {
    if (!open) return
    useEnhanceStore.getState().reset()
    let cancelled = false
    void Promise.all([probeModel("denoise"), probeModel("superres-x4")]).then(([denoise, superres]) => {
      if (!cancelled) useEnhanceStore.getState().set({ models: { denoise, superres } })
    })
    return () => {
      cancelled = true
    }
  }, [open])

  return (
    <div className="grid grid-cols-2 gap-3">
      <OptionCard
        selected={selected === "denoise"}
        icon={<ImageUpscale className="size-4" aria-hidden="true" />}
        title={t("ai.enhancement-dialog.ai-denoise")}
        desc={t("ai.enhancement-dialog.denoise-desc")}
        note={models.denoise ? undefined : t("ai.enhancement-dialog.ai-model-not-installed")}
        onSelect={() => useEnhanceStore.getState().set({ selected: "denoise" })}
      />
      <OptionCard
        selected={selected === "superres"}
        icon={<ScanSearch className="size-4" aria-hidden="true" />}
        title={t("ai.enhancement-dialog.ai-super-resolution")}
        desc={t("ai.enhancement-dialog.superres-desc")}
        note={models.superres ? undefined : t("ai.enhancement-dialog.ai-model-not-installed")}
        onSelect={() => useEnhanceStore.getState().set({ selected: "superres" })}
      />
    </div>
  )
}
