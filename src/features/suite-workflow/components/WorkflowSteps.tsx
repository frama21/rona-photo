import { Badge } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { STEPS } from "../constants/suite-workflow.constants"

/** The four numbered steps; the app you are in carries "You are here". */
export function WorkflowSteps() {
  const t = useT()
  return (
    <ol className="flex flex-col gap-3">
      {STEPS.map((s, i) => (
        <li key={s.key} className="flex items-start gap-3">
          <span
            className={`flex size-6 shrink-0 items-center justify-center rounded-full text-sm font-medium text-on-accent ${s.fill}`}
            aria-hidden="true"
          >
            {i + 1}
          </span>
          <span className="min-w-0 flex-1 text-sm leading-5">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-sm font-medium">{t(`suite.workflow-dialog.${s.key}-title`)}</span>
              {s.here && <Badge variant="outline">{t("suite.workflow-dialog.you-are-here")}</Badge>}
            </span>
            <span className="block text-fg-muted">{t(`suite.workflow-dialog.${s.key}-text`)}</span>
          </span>
        </li>
      ))}
    </ol>
  )
}
