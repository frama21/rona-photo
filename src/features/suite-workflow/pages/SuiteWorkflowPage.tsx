/** "Suite workflow" dialog (design-system README, "Alur kerja suite"): four numbered steps, this app marked. Composition only. */
import { ModalFrame } from "@/shared/components/ModalFrame"
import { WorkflowFooter, WorkflowHeader, WorkflowSteps } from "../components"

export function SuiteWorkflowDialog() {
  return (
    <ModalFrame id="suite-workflow" className="max-w-[480px]">
      <WorkflowHeader />
      <WorkflowSteps />
      <WorkflowFooter />
    </ModalFrame>
  )
}
