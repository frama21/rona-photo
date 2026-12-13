/** "Copy diagnostics" (SRS-FTR-040/041, TC-134): shown for review; copies to the clipboard only on the button press. */
import { ModalFrame } from "@/shared/components/ModalFrame"
import { DiagnosticsHeader } from "../components/DiagnosticsHeader"
import { DiagnosticsReport } from "../components/DiagnosticsReport"

export function DiagnosticsDialog() {
  return (
    <ModalFrame id="diagnostics" className="max-w-lg">
      <DiagnosticsHeader />
      <DiagnosticsReport />
    </ModalFrame>
  )
}
