/** "Copy diagnostics" (SRS-FTR-040/041, TC-134): shown for review; copies to the clipboard only on the button press. */
import { ModalFrame } from "@/shared/components/ModalFrame"
import { DiagnosticsHeader, DiagnosticsReport } from "../components"

export function DiagnosticsDialog() {
  return (
    <ModalFrame id="diagnostics" className="max-w-lg">
      <DiagnosticsHeader />
      <DiagnosticsReport />
    </ModalFrame>
  )
}
