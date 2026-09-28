import { lazy, Suspense } from "react"
import type { CompactProps } from "../types/panel-registry.types"

// Loaded when the Presets panel first opens, not with Develop (keeps the develop chunk in budget).
const PresetsPanel = lazy(() =>
  import("@/modules/develop/components/presets").then(m => ({ default: m.PresetsPanel }))
)

/** The Presets panel, loaded on first open. */
export function PresetsSection({ compact }: Readonly<CompactProps>) {
  return (
    <Suspense fallback={null}>
      <PresetsPanel compact={compact} />
    </Suspense>
  )
}
