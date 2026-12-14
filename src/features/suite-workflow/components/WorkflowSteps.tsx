import { Badge } from "@/shared/components/ui"
import { useT } from "@/shared/i18n"
import { STEPS } from "../constants"

/**
 * The four numbered steps, laid out as NATA's (design-system README, "Alur kerja suite", 2026-12-14): number, title over
 * its text, the badge at the right end ("You are here" on this app, "Coming soon" on KALA). NATA and RONA are links.
 */
export function WorkflowSteps() {
  const t = useT()
  return (
    <ol className="grid gap-1">
      {STEPS.map((s, i) => (
        <li key={s.key} className="flex items-start gap-3 rounded-sm px-3 py-2">
          <span
            className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-xs font-medium text-on-accent ${s.fill}`}
            aria-hidden="true"
          >
            {i + 1}
          </span>
          <div className="min-w-0 flex-1 text-sm">
            <div className="font-medium">
              {s.url ? (
                <a
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-sm underline-offset-2 outline-none hover:underline focus-visible:underline focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {t(`suite.workflow-dialog.${s.key}-title`)}
                </a>
              ) : (
                t(`suite.workflow-dialog.${s.key}-title`)
              )}
            </div>
            <div className="text-fg-muted">{t(`suite.workflow-dialog.${s.key}-text`)}</div>
          </div>
          {s.here && <Badge variant="accent">{t("suite.workflow-dialog.you-are-here")}</Badge>}
          {s.soon && <Badge>{t("suite.workflow-dialog.coming-soon")}</Badge>}
        </li>
      ))}
    </ol>
  )
}
