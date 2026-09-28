import { lazy, Suspense } from "react"
import type { CompactProps } from "../types/panel-registry.types"

// Loaded when the Profile section first opens, not with Develop (keeps the develop chunk in budget).
const ProfileGallery = lazy(() =>
  import("@/modules/develop/components/presets").then(m => ({ default: m.ProfileGallery }))
)
const ProfilePanel = lazy(() =>
  import("@/modules/develop/components/presets").then(m => ({ default: m.ProfilePanel }))
)

/** Edit ▸ Profile: a gallery strip on mobile, a list with a hover preview on desktop. */
export function ProfileSection({ compact }: Readonly<CompactProps>) {
  return <Suspense fallback={null}>{compact ? <ProfileGallery /> : <ProfilePanel />}</Suspense>
}
