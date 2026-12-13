/**
 * Selective Sync dialog (PRD FR-PRE-003): copies chosen panels of the active
 * image's edit settings onto the other selected photos. Opened with `openModal("preset-sync")` from the Develop
 * filmstrip. Composition only.
 */
import { ModalFrame } from "@/shared/components/ModalFrame"
import { Separator } from "@/shared/components/ui"
import { MatchExposures } from "../components/MatchExposures"
import { PanelChecklist } from "../components/PanelChecklist"
import { SyncFooter } from "../components/SyncFooter"
import { SyncHeader } from "../components/SyncHeader"
import { SyncSourceSummary } from "../components/SyncSourceSummary"

export function SyncSettingsDialog() {
  return (
    <ModalFrame id="preset-sync" className="max-w-md">
      <SyncHeader />
      <SyncSourceSummary />
      <Separator />
      <PanelChecklist />
      <Separator />
      <MatchExposures />
      <SyncFooter />
    </ModalFrame>
  )
}
