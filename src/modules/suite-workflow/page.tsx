/** "Suite workflow" dialog (design-system README, "Alur kerja suite"): four numbered steps, this app marked. */
import { ModalFrame } from "@/shared/components/modal-frame"
import { Badge, DialogDescription, DialogHeader, DialogTitle } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { STEPS } from "./constants/suite-workflow.constant"

export function SuiteWorkflowDialog() {
  const t = useT()
  return (
    <ModalFrame id="suite-workflow" className="max-w-[480px]">
      <DialogHeader>
        <DialogTitle>{t("suite.workflow-dialog.title")}</DialogTitle>
        <DialogDescription>{t("suite.workflow-dialog.intro")}</DialogDescription>
      </DialogHeader>
      <ol className="flex flex-col gap-3">
        {STEPS.map((s, i) => (
          <li key={s.key} className="flex items-start gap-3">
            <span
              className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium text-on-accent ${s.fill}`}
              aria-hidden="true"
            >
              {i + 1}
            </span>
            <span className="min-w-0 flex-1 text-[13px] leading-[18px]">
              <span className="font-medium">{t(`suite.workflow-dialog.${s.key}-title`)}</span>
              <span className="block text-fg-muted">{t(`suite.workflow-dialog.${s.key}-text`)}</span>
            </span>
            {s.here && <Badge variant="outline">{t("suite.workflow-dialog.you-are-here")}</Badge>}
          </li>
        ))}
      </ol>
    </ModalFrame>
  )
}
