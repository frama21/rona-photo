/**
 * Enhancement dialog (FR-AI-004/005): pick ONE AI op — denoise or
 * super-resolution — preview the source, choose duplicate or replace, and bake
 * it into a best-effort .DNG. Store-driven so a single mounted instance serves
 * both Library (multi-select batch) and Develop (single photo). RAW-only:
 * non-RAW targets are skipped and the count reflects only the RAW photos. Composition only.
 */
import { ModalFrame } from "@/shared/components/ModalFrame"
import {
  EnhanceCount,
  EnhanceFooter,
  EnhanceHeader,
  EnhanceOptions,
  EnhanceOutput,
  EnhanceSettings,
  SlowDeviceNote
} from "../components"
import { onEnhanceOpenChange } from "../helpers"

export function EnhancementDialog() {
  return (
    <ModalFrame id="enhance" className="max-w-lg" onOpenChange={onEnhanceOpenChange}>
      <EnhanceHeader />
      <div className="flex flex-col gap-4">
        <EnhanceCount />
        <EnhanceOptions />
        <EnhanceSettings />
        <EnhanceOutput />
      </div>
      <SlowDeviceNote />
      <EnhanceFooter />
    </ModalFrame>
  )
}
