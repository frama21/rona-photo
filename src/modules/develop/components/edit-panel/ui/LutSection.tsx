import { lazy, Suspense } from "react"
import { LutPanel } from "./panels/LutPanel"
import type { CompactProps } from "../types/panel-registry.types"

// Mobile: LUTs live under Presets as a filmstrip (desktop shows it as a section under the Presets list).
const LutGallery = lazy(() =>
  import("@/modules/develop/components/presets").then(m => ({ default: m.LutGallery }))
)

/** The LUT panel: a gallery strip on mobile, the LUT controls on desktop. */
export function LutSection({ compact }: CompactProps) {
  return compact ? (
    <Suspense fallback={null}>
      <LutGallery />
    </Suspense>
  ) : (
    <LutPanel />
  )
}
